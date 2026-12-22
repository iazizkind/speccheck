import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  BarChart,
  Box,
  Button,
  DynamicTable,
  Heading,
  Inline,
  Link,
  LineChart,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
  TextArea,
  Textfield,
} from '@forge/react';
import { invoke } from '@forge/bridge';

// =====================================================================
// Shared helpers
// =====================================================================

// One-click demo data (3 failures with the example specs)
const SAMPLE_CSV = `board_id,test_name,value,unit,timestamp
PCB-001,VCC_3V3,3.31,V,2026-12-12T10:00:00Z
PCB-001,IDLE_CURRENT,85,mA,2026-12-12T10:00:05Z
PCB-001,RIPPLE_3V3,32,mV,2026-12-12T10:00:10Z
PCB-002,VCC_3V3,3.52,V,2026-12-12T10:01:00Z
PCB-002,IDLE_CURRENT,96,mA,2026-12-12T10:01:05Z
PCB-002,RIPPLE_3V3,58,mV,2026-12-12T10:01:10Z
PCB-003,VCC_3V3,3.29,V,2026-12-12T10:02:00Z
PCB-003,CLK_FREQ,50.02,MHz,2026-12-12T10:02:05Z
PCB-003,IDLE_CURRENT,131,mA,2026-12-12T10:02:10Z`;

// Which colour label to show for each status
const STATUS_LOZENGE = {
  PASS: 'success', // green
  FAIL: 'removed', // red
  INVALID: 'moved', // yellow
  NO_SPEC: 'default', // grey
};

// "3.31 V", or "—" if there's no number
const formatValue = (r) => {
  if (r.value === null) return r.rawValue || '—';
  return r.unit ? `${r.value} ${r.unit}` : `${r.value}`;
};

// "3.135 – 3.465", "≤ 120", "≥ 4.75", or "—"
const formatLimits = (low, high) => {
  if (low === null && high === null) return '—';
  if (low === null) return `≤ ${high}`;
  if (high === null) return `≥ ${low}`;
  return `${low} – ${high}`;
};

// "1 board", "3 boards"
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Link to a Jira issue (relative link = stays on this Jira site)
const IssueLink = ({ issueKey }) => <Link href={`/browse/${issueKey}`}>{issueKey}</Link>;

// =====================================================================
// Tab 1: Check log
// =====================================================================

const RESULTS_HEAD = {
  cells: [
    { key: 'board', content: 'Board', isSortable: true },
    { key: 'test', content: 'Test', isSortable: true },
    { key: 'value', content: 'Value' },
    { key: 'limits', content: 'Limits' },
    { key: 'status', content: 'Status', isSortable: true },
    { key: 'reason', content: 'Details' },
    { key: 'ticket', content: 'Ticket' },
  ],
};

// Box that reports what happened when creating tickets
const TicketSummary = ({ result }) => {
  if (!result.ok) {
    return (
      <SectionMessage appearance="error" title="Couldn't create tickets">
        <Text>{result.error}</Text>
      </SectionMessage>
    );
  }

  const count = (action) => result.outcomes.filter((o) => o.action === action).length;
  const created = count('created');
  const existing = count('existing');
  const failed = count('error');

  let title = `${plural(created, 'ticket')} created`;
  if (existing > 0) title += `, ${existing} already open`;
  if (failed > 0) title += `, ${failed} failed`;

  return (
    <SectionMessage appearance={failed > 0 ? 'warning' : 'success'} title={title}>
      {result.outcomes.map((o) => {
        const what = `${o.boardId} / ${o.testName}`;
        if (o.action === 'created') {
          return (
            <Text key={o.line}>
              <IssueLink issueKey={o.issueKey} /> created for {what}
            </Text>
          );
        }
        if (o.action === 'existing') {
          return (
            <Text key={o.line}>
              <IssueLink issueKey={o.issueKey} /> is already open for {what}, so no new ticket
            </Text>
          );
        }
        if (o.action === 'duplicate-in-log') {
          return (
            <Text key={o.line}>
              {what} failed again (line {o.line}): same ticket <IssueLink issueKey={o.issueKey} />
            </Text>
          );
        }
        return (
          <Text key={o.line}>
            Could not create a ticket for {what}: {o.error}
          </Text>
        );
      })}
      {result.skippedOverLimit > 0 && (
        <Text>
          {plural(result.skippedOverLimit, 'more failure')} not processed yet. Click the button again to continue.
        </Text>
      )}
    </SectionMessage>
  );
};

const Results = ({ data, ticketResult, creating, onCreateTickets }) => {
  const { results, summary, parseErrors } = data;

  // Summary box: yellow if anything failed, blue if some rows couldn't be checked,
  // green only if truly everything passed
  const notChecked = summary.invalid + summary.noSpec;
  let summaryAppearance = 'success';
  let summaryTitle = 'All measurements passed';
  if (summary.fail > 0) {
    summaryAppearance = 'warning';
    summaryTitle = `${plural(summary.fail, 'failed measurement')} on ${plural(summary.boardsFailed, 'board')}`;
  } else if (notChecked > 0) {
    summaryAppearance = 'information';
    summaryTitle = `No failures, but ${plural(notChecked, 'measurement')} could not be checked`;
  }

  // Which ticket belongs to which row (filled in after tickets are created)
  const ticketByLine = {};
  if (ticketResult?.ok) {
    for (const o of ticketResult.outcomes) {
      if (o.issueKey) ticketByLine[o.line] = o.issueKey;
    }
  }

  // Show the button if there are failures and they haven't all been handled yet
  const showTicketButton =
    summary.fail > 0 && (!ticketResult?.ok || ticketResult.skippedOverLimit > 0);

  const rows = results.map((r) => ({
    key: `line-${r.line}`,
    cells: [
      { key: 'board', content: r.boardId },
      { key: 'test', content: r.testName },
      { key: 'value', content: formatValue(r) },
      { key: 'limits', content: formatLimits(r.low, r.high) },
      { key: 'status', content: <Lozenge appearance={STATUS_LOZENGE[r.status]}>{r.status}</Lozenge> },
      { key: 'reason', content: r.reason || '' },
      { key: 'ticket', content: ticketByLine[r.line] ? <IssueLink issueKey={ticketByLine[r.line]} /> : '' },
    ],
  }));

  return (
    <Stack space="space.200">
      <SectionMessage appearance={summaryAppearance} title={summaryTitle}>
        <Text>
          {summary.total} checked · {summary.pass} pass · {summary.fail} fail ·{' '}
          {summary.invalid} invalid · {summary.noSpec} no spec · {plural(summary.boardsTested, 'board')}
        </Text>
      </SectionMessage>

      {parseErrors.length > 0 && (
        <SectionMessage appearance="warning" title={`${plural(parseErrors.length, 'row')} skipped`}>
          {parseErrors.slice(0, 5).map((e) => (
            <Text key={`${e.line}-${e.message}`}>
              Line {e.line}: {e.message}
            </Text>
          ))}
        </SectionMessage>
      )}

      {showTicketButton && (
        <Inline>
          <Button appearance="primary" onClick={onCreateTickets} isDisabled={creating}>
            {creating ? 'Creating tickets…' : `Create Jira tickets for ${plural(summary.fail, 'failure')}`}
          </Button>
        </Inline>
      )}

      {ticketResult && <TicketSummary result={ticketResult} />}

      <DynamicTable head={RESULTS_HEAD} rows={rows} rowsPerPage={20} />
    </Stack>
  );
};

const CheckLogTab = () => {
  const [csv, setCsv] = useState('');
  const [checkedCsv, setCheckedCsv] = useState(''); // the exact text the results came from
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState(null);
  const [creating, setCreating] = useState(false);
  const [ticketResult, setTicketResult] = useState(null);

  const runCheck = async () => {
    setLoading(true);
    setResponse(null);
    setTicketResult(null);
    try {
      const res = await invoke('checkLog', { csvText: csv });
      setResponse(res);
      if (res.ok) setCheckedCsv(csv);
    } catch (err) {
      setResponse({ ok: false, error: 'Could not reach the backend. Please try again.' });
    } finally {
      setLoading(false);
    }
  };

  const createTickets = async () => {
    setCreating(true);
    try {
      const res = await invoke('createTickets', { csvText: checkedCsv });
      setTicketResult(res);
    } catch (err) {
      setTicketResult({ ok: false, error: `Ticket creation failed: ${err?.message || 'unknown error'}` });
    } finally {
      setCreating(false);
    }
  };

  const clearAll = () => {
    setCsv('');
    setCheckedCsv('');
    setResponse(null);
    setTicketResult(null);
  };

  return (
    <Stack space="space.200">
      <Text>
        Paste a CSV test log (board_id, test_name, value, unit). Each measurement is checked against the limits on the
        Spec limits tab.
      </Text>

      <TextArea
        value={csv}
        onChange={(e) => setCsv(e.target.value)}
        placeholder="board_id,test_name,value,unit"
      />

      <Inline space="space.100">
        <Button appearance="primary" onClick={runCheck} isDisabled={loading || csv.trim() === ''}>
          {loading ? 'Checking…' : 'Check log'}
        </Button>
        <Button onClick={() => setCsv(SAMPLE_CSV)}>Load sample data</Button>
        <Button appearance="subtle" onClick={clearAll}>Clear</Button>
      </Inline>

      {response && !response.ok && (
        <SectionMessage appearance="error" title="Couldn't check this log">
          <Text>{response.error}</Text>
        </SectionMessage>
      )}

      {response?.ok && (
        <Results
          data={response}
          ticketResult={ticketResult}
          creating={creating}
          onCreateTickets={createTickets}
        />
      )}
    </Stack>
  );
};

// =====================================================================
// Tab 2: Spec limits
// =====================================================================

const SPECS_HEAD = {
  cells: [
    { key: 'testName', content: 'Test name' },
    { key: 'low', content: 'Low limit' },
    { key: 'high', content: 'High limit' },
    { key: 'unit', content: 'Unit' },
    { key: 'remove', content: '' },
  ],
};

// Every editor row gets its own id, so React (and the table) can tell rows apart
// even while the user is typing a new test name or removing rows.
let nextRowId = 1;
const withIds = (rows) => rows.map((r) => ({ ...r, id: nextRowId++ }));
const emptyRow = () => ({ id: nextRowId++, testName: '', low: '', high: '', unit: '' });

const SpecLimitsTab = () => {
  const [rows, setRows] = useState(null); // null = still loading
  const [isDefault, setIsDefault] = useState(false); // true = showing example limits, nothing saved yet
  const [dirty, setDirty] = useState(false); // true = there are unsaved changes
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState(null);
  // The coloured box under the buttons: { appearance, title, lines: [] } or null
  const [message, setMessage] = useState(null);

  // Ask the backend for this space's saved limits
  const load = async () => {
    setLoadError(null);
    setMessage(null);
    try {
      const res = await invoke('getSpecs');
      if (!res.ok) {
        setLoadError(res.error);
        return;
      }
      setRows(withIds(res.rows));
      setIsDefault(res.isDefault);
      setDirty(false);
    } catch (err) {
      setLoadError('Could not reach the backend. Please try again.');
    }
  };

  // Load once, when the tab is first opened
  useEffect(() => {
    load();
  }, []);

  // Change one text box in one row
  const updateRow = (id, field, value) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: value } : r)));
    setDirty(true);
    if (message?.appearance === 'success') setMessage(null);
  };

  const addRow = () => {
    setRows((prev) => [...prev, emptyRow()]);
    setDirty(true);
  };

  const removeRow = (id) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
    setDirty(true);
  };

  // Send all rows to the backend. It checks them and saves only if all are valid.
  const save = async () => {
    setSaving(true);
    setMessage(null);
    try {
      // The backend doesn't need our row ids
      const res = await invoke('saveSpecs', { rows: rows.map(({ id, ...rest }) => rest) });
      if (res.ok) {
        setRows(withIds(res.rows));
        setIsDefault(false);
        setDirty(false);
        setMessage({
          appearance: 'success',
          title: `Saved limits for ${plural(res.rows.length, 'test')}`,
          lines: ['Check your log again to use the new limits.'],
        });
      } else if (res.errors) {
        setMessage({
          appearance: 'error',
          title: 'Nothing was saved. Please fix these rows:',
          lines: res.errors.map((e) => (e.row > 0 ? `Row ${e.row}: ${e.message}` : e.message)),
        });
      } else {
        setMessage({ appearance: 'error', title: 'Nothing was saved', lines: [res.error] });
      }
    } catch (err) {
      setMessage({ appearance: 'error', title: 'Nothing was saved', lines: ['Could not reach the backend.'] });
    } finally {
      setSaving(false);
    }
  };

  if (loadError) {
    return (
      <SectionMessage appearance="error" title="Couldn't load spec limits">
        <Text>{loadError}</Text>
        <Button onClick={load}>Try again</Button>
      </SectionMessage>
    );
  }

  if (rows === null) {
    return <Spinner label="Loading spec limits" />;
  }

  // One table row per test; every cell is a text box
  const tableRows = rows.map((r) => ({
    key: `spec-${r.id}`,
    cells: [
      {
        key: 'testName',
        content: (
          <Textfield
            value={r.testName}
            placeholder="e.g. VCC_3V3"
            onChange={(e) => updateRow(r.id, 'testName', e.target.value)}
          />
        ),
      },
      {
        key: 'low',
        content: (
          <Textfield
            value={r.low}
            placeholder="no limit"
            onChange={(e) => updateRow(r.id, 'low', e.target.value)}
          />
        ),
      },
      {
        key: 'high',
        content: (
          <Textfield
            value={r.high}
            placeholder="no limit"
            onChange={(e) => updateRow(r.id, 'high', e.target.value)}
          />
        ),
      },
      {
        key: 'unit',
        content: (
          <Textfield
            value={r.unit}
            placeholder="e.g. V"
            onChange={(e) => updateRow(r.id, 'unit', e.target.value)}
          />
        ),
      },
      {
        key: 'remove',
        content: (
          <Button appearance="subtle" onClick={() => removeRow(r.id)}>
            Remove
          </Button>
        ),
      },
    ],
  }));

  return (
    <Stack space="space.200">
      <Text>
        A measurement passes if it is between the low and high limit (inclusive). Leave a limit blank for "no limit".
        Limits written in the CSV itself (low_limit / high_limit columns) take priority over these.
      </Text>

      {isDefault && (
        <SectionMessage appearance="information" title="These are example limits">
          <Text>Change them to match your product, then click Save. Each Jira space keeps its own limits.</Text>
        </SectionMessage>
      )}

      <DynamicTable
        head={SPECS_HEAD}
        rows={tableRows}
        emptyView={<Text>No tests yet. Click "Add test" to add one.</Text>}
      />

      <Inline space="space.100">
        <Button onClick={addRow}>Add test</Button>
        <Button appearance="primary" onClick={save} isDisabled={saving || !dirty}>
          {saving ? 'Saving…' : 'Save limits'}
        </Button>
        <Button appearance="subtle" onClick={load} isDisabled={saving || !dirty}>
          Discard changes
        </Button>
      </Inline>

      {message && (
        <SectionMessage appearance={message.appearance} title={message.title}>
          {message.lines.map((line, i) => (
            <Text key={`${i}-${line}`}>{line}</Text>
          ))}
        </SectionMessage>
      )}
    </Stack>
  );
};

// =====================================================================
// Tab 3: Insights (adds up every log ever checked in this space)
// =====================================================================

const TESTS_HEAD = {
  cells: [
    { key: 'test', content: 'Test' },
    { key: 'failed', content: 'Failed' },
    { key: 'checked', content: 'Checked' },
    { key: 'rate', content: 'Fail rate' },
    { key: 'logs', content: 'Logs with failures' },
  ],
};

const BOARDS_HEAD = {
  cells: [
    { key: 'board', content: 'Board' },
    { key: 'failures', content: 'Failures' },
  ],
};

// "13 Dec 2026, 21:05" in the user's own time zone
const formatDate = (iso) =>
  new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

// isActive = this tab is the one on screen. We reload every time it's opened,
// so checks you just ran on the Check log tab show up straight away.
const InsightsTab = ({ isActive }) => {
  const [insights, setInsights] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await invoke('getInsights');
      if (res.ok) setInsights(res.insights);
      else setError(res.error);
    } catch (err) {
      setError('Could not reach the backend. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isActive) load();
  }, [isActive]);

  if (error) {
    return (
      <SectionMessage appearance="error" title="Couldn't load insights">
        <Text>{error}</Text>
        <Button onClick={load}>Try again</Button>
      </SectionMessage>
    );
  }

  if (insights === null) {
    return <Spinner label="Loading insights" />;
  }

  if (insights.logsChecked === 0) {
    return (
      <SectionMessage appearance="information" title="No checks yet">
        <Text>Check a log on the Check log tab, then come back here to see which tests fail most.</Text>
      </SectionMessage>
    );
  }

  const testRows = insights.tests.map((t) => ({
    key: `test-${t.testName}`,
    cells: [
      { key: 'test', content: t.testName },
      { key: 'failed', content: t.failed > 0 ? <Lozenge appearance="removed">{t.failed}</Lozenge> : '0' },
      { key: 'checked', content: `${t.checked}` },
      { key: 'rate', content: `${t.failRatePercent}%` },
      { key: 'logs', content: `${t.logsWithFailures} of ${insights.logsChecked}` },
    ],
  }));

  // Chart data: the tests that failed at least once (top 10), and failures per checked log over time
  const failingTests = insights.tests
    .filter((t) => t.failed > 0)
    .slice(0, 10)
    .map((t) => ({ test: t.testName, failures: t.failed }));
  const failuresOverTime = [...insights.recentChecks]
    .reverse() // recentChecks is newest first; a chart reads left (old) to right (new)
    // Number each log. The chart merges points that share a label, and logs checked in
    // the same minute (e.g. several files attached at once) have the same date label.
    .map((c, i) => ({ check: `${i + 1}. ${formatDate(c.checkedAt)}`, failures: c.fail }));

  const boardRows = insights.boards.map((b) => ({
    key: `board-${b.boardId}`,
    cells: [
      { key: 'board', content: b.boardId },
      { key: 'failures', content: `${b.failures}` },
    ],
  }));

  return (
    <Stack space="space.300">
      <SectionMessage
        appearance={insights.measurementsFailed > 0 ? 'warning' : 'success'}
        title={`${insights.failRatePercent}% of measurements failed`}
      >
        <Text>
          {plural(insights.logsChecked, 'log')} checked since {formatDate(insights.firstCheck)} ·{' '}
          {insights.measurementsChecked} measurements · {insights.measurementsFailed} failed
        </Text>
        <Text>Checking the same log again replaces its earlier result, so nothing is counted twice.</Text>
      </SectionMessage>

      {failingTests.length > 0 && (
        <BarChart
          data={failingTests}
          xAccessor="test"
          yAccessor="failures"
          title="Failures by test"
          subtitle="Tests that failed at least once, most failures first"
          height={300}
        />
      )}

      {failuresOverTime.length >= 2 && (
        <LineChart
          data={failuresOverTime}
          xAccessor="check"
          yAccessor="failures"
          title="Failures per checked log"
          subtitle="The last 10 logs, oldest on the left"
          height={300}
        />
      )}

      <Stack space="space.100">
        <Heading size="small">Tests that fail most</Heading>
        <DynamicTable head={TESTS_HEAD} rows={testRows} rowsPerPage={10} />
      </Stack>

      <Stack space="space.100">
        <Heading size="small">Boards with the most failures</Heading>
        <DynamicTable
          head={BOARDS_HEAD}
          rows={boardRows}
          emptyView={<Text>No board has failed a test yet.</Text>}
        />
      </Stack>

      <Inline>
        <Button onClick={load} isDisabled={loading}>
          {loading ? 'Refreshing…' : 'Refresh'}
        </Button>
      </Inline>
    </Stack>
  );
};

// =====================================================================
// The page: a one-line intro and three tabs (Jira already shows the "SpecCheck" title)
// =====================================================================

const App = () => {
  // Which tab is on screen (0 = Check log, 1 = Spec limits, 2 = Insights)
  const [tab, setTab] = useState(0);

  return (
    <Stack space="space.200">
      <Text>Check hardware test logs against spec limits, and turn failures into Jira tickets.</Text>
      {/* A tab is only drawn the first time you open it, then it stays in memory,
          so switching tabs doesn't lose your pasted log or unsaved limits. */}
      <Tabs id="speccheck-tabs" onChange={(index) => setTab(index)}>
        <TabList>
          <Tab>Check log</Tab>
          <Tab>Spec limits</Tab>
          <Tab>Insights</Tab>
        </TabList>
        <TabPanel>
          <Box paddingBlock="space.200">
            <CheckLogTab />
          </Box>
        </TabPanel>
        <TabPanel>
          <Box paddingBlock="space.200">
            <SpecLimitsTab />
          </Box>
        </TabPanel>
        <TabPanel>
          <Box paddingBlock="space.200">
            <InsightsTab isActive={tab === 2} />
          </Box>
        </TabPanel>
      </Tabs>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
