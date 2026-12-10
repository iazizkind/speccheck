import React, { useState } from 'react';
import ForgeReconciler, {
  Button,
  DynamicTable,
  Heading,
  Inline,
  Lozenge,
  SectionMessage,
  Stack,
  Text,
  TextArea,
} from '@forge/react';
import { invoke } from '@forge/bridge';

// One-click demo data (3 failures with the default specs)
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

const TABLE_HEAD = {
  cells: [
    { key: 'board', content: 'Board', isSortable: true },
    { key: 'test', content: 'Test', isSortable: true },
    { key: 'value', content: 'Value' },
    { key: 'limits', content: 'Limits' },
    { key: 'status', content: 'Status', isSortable: true },
    { key: 'reason', content: 'Details' },
  ],
};

const Results = ({ data }) => {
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

  const rows = results.map((r) => ({
    key: `line-${r.line}`,
    cells: [
      { key: 'board', content: r.boardId },
      { key: 'test', content: r.testName },
      { key: 'value', content: formatValue(r) },
      { key: 'limits', content: formatLimits(r.low, r.high) },
      { key: 'status', content: <Lozenge appearance={STATUS_LOZENGE[r.status]}>{r.status}</Lozenge> },
      { key: 'reason', content: r.reason || '' },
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

      <DynamicTable head={TABLE_HEAD} rows={rows} rowsPerPage={20} />
    </Stack>
  );
};

const App = () => {
  const [csv, setCsv] = useState('');
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState(null);

  const runCheck = async () => {
    setLoading(true);
    setResponse(null);
    try {
      const res = await invoke('checkLog', { csvText: csv });
      setResponse(res);
    } catch (err) {
      setResponse({ ok: false, error: 'Could not reach the backend. Please try again.' });
    } finally {
      setLoading(false);
    }
  };

  const clearAll = () => {
    setCsv('');
    setResponse(null);
  };

  return (
    <Stack space="space.200">
      <Heading size="medium">SpecCheck: test log checker</Heading>
      <Text>Paste a CSV test log (board_id, test_name, value, unit). Each measurement is checked against its spec limits.</Text>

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

      {response?.ok && <Results data={response} />}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);