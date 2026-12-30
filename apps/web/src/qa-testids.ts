export const QA_TID = {
  page: 'qa-page',
  link: 'qa-link',
  buildSha: 'qa-build-sha',
  accounts: 'qa-accounts',
  account: (email: string) => `qa-account-${email.split('@')[0]}`,
  reset: 'qa-reset',
  dqReader: 'qa-dq-reader',
  openapiLink: 'qa-openapi-link',
  docsLink: 'qa-docs-link',
} as const;
