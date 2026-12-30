import { useEffect, useState } from 'react';
import { api, apiBase, type DemoAccounts } from '../api.ts';
import { qaMessages } from '../qa-i18n.ts';
import { QA_TID } from '../qa-testids.ts';
import { useApp } from '../state.tsx';

const SEEDED: DemoAccounts = {
  password: 'Sapphire123!',
  accounts: [
    { role: 'patient', email: 'patient@sapphire.test', name: 'Ana Torres' },
    { role: 'receptionist', email: 'reception@sapphire.test', name: 'Marta Vidal' },
    { role: 'claims_analyst', email: 'analyst@sapphire.test', name: 'Diego Ramos' },
  ],
};

const DQ_TABLES = 'patients, doctors, policies, slots, appointments, eligibility_checks, claims, ledger_entries, payer_feed_rows';

export const shortSha = (sha: string) => (/^[0-9a-f]{40}$/i.test(sha) ? sha.slice(0, 7) : sha);

export function Qa() {
  const { t, lang } = useApp();
  const q = qaMessages[lang];
  const [demo, setDemo] = useState(SEEDED);
  const [sha, setSha] = useState(__BUILD_SHA__ || 'dev');
  useEffect(() => {
    api<DemoAccounts>('/meta/demo-accounts').then(setDemo).catch(() => {});
    if (!__BUILD_SHA__) api<{ sha: string }>('/meta/build').then((b) => setSha(b.sha)).catch(() => {});
  }, []);
  const base = apiBase();
  const absolute = new URL(base || '/', window.location.origin).href.replace(/\/$/, '');
  const reset = (profile: string) =>
    `curl -X POST ${absolute}/admin/reset \\\n  -H 'content-type: application/json' \\\n  -H "x-admin-token: $ADMIN_TOKEN" \\\n  -d '{"profile":"${profile}","seed":42}'`;

  return (
    <div className="qa" data-testid={QA_TID.page}>
      <div className="qa-head">
        <h2>{q.title}</h2>
        <span className="badge" data-testid={QA_TID.buildSha} title={sha}>
          {q.build}: {shortSha(sha)}
        </span>
      </div>
      <p className="muted">{q.lead}</p>

      <section className="card" aria-labelledby="qa-accounts-title">
        <h3 id="qa-accounts-title">{q.accounts}</h3>
        <p className="muted">
          {q.accountsNote} <code>{demo.password}</code>
        </p>
        <div className="table-wrapper">
          <table data-testid={QA_TID.accounts}>
            <thead>
              <tr>
                <th scope="col">{q.role}</th>
                <th scope="col">{q.email}</th>
                <th scope="col">{q.name}</th>
              </tr>
            </thead>
            <tbody>
              {demo.accounts.map((a) => (
                <tr key={a.email} data-testid={QA_TID.account(a.email)}>
                  <th scope="row">
                    {t(`role.${a.role}`)} <code>{a.role}</code>
                  </th>
                  <td data-label={q.email}>
                    <code>{a.email}</code>
                  </td>
                  <td data-label={q.name}>{a.name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted">{q.accountsExtra}</p>
      </section>

      <section className="card" aria-labelledby="qa-reset-title" data-testid={QA_TID.reset}>
        <h3 id="qa-reset-title">{q.reset}</h3>
        <p>{q.resetIntro}</p>
        <ul>
          <li>{q.resetClean}</li>
          <li>{q.resetDq}</li>
        </ul>
        <pre className="code">{reset('clean')}</pre>
        <pre className="code">{reset('dq-basic')}</pre>
        <p className="msg warn">{q.resetShared}</p>
        <p>{q.resetLocal}</p>
        <pre className="code">docker compose up --build</pre>
      </section>

      <section className="card" aria-labelledby="qa-dq-title" data-testid={QA_TID.dqReader}>
        <h3 id="qa-dq-title">{q.dq}</h3>
        <p>{q.dqIntro}</p>
        <pre className="code">postgres://dq_reader:dq_reader@localhost:5432/sapphire</pre>
        <p className="muted">
          {q.dqTables}: <code>{DQ_TABLES}</code>. {q.dqNote}
        </p>
      </section>

      <section className="card" aria-labelledby="qa-api-title">
        <h3 id="qa-api-title">{q.api}</h3>
        <div className="row">
          <a className="btn" href={`${base}/docs`} data-testid={QA_TID.docsLink} target="_blank" rel="noreferrer">
            {q.docs}
          </a>
          <a className="btn ghost" href={`${base}/openapi.json`} data-testid={QA_TID.openapiLink} target="_blank" rel="noreferrer">
            {q.openapi}
          </a>
        </div>
      </section>
    </div>
  );
}
