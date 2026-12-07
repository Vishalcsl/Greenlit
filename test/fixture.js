export const URL_A = 'https://docs.example.com/oauth';
export const PAGE = { url: URL_A, status: 200, title: 'OAuth apps', thin: false, links: [], text: 'Create an app in the console.\nReview takes 5 business days on average.\nAccess tokens expire after one hour.' };
const step = (title, milestone, owner) => ({ title, milestone, owner, detail: 'Do it.', url: '', evidence: [] });

export const draft = () => ({
  outcome: 'oauth', name: 'Acme <b>', domain: 'example.com', verdict: 'Works today; public use needs a short review.', difficulty: 'moderate', startUrl: 'https://example.com/apps',
  milestones: [
    { id: 'self', handsOnMinutes: [10, 20], waitDays: [0, 0], note: 'Yours.', evidence: ['S1'] },
    { id: 'pilot', handsOnMinutes: [10, 20], waitDays: [0, 0], note: 'A few.', evidence: ['S1'] },
    { id: 'public', handsOnMinutes: [30, 60], waitDays: [7, 7], note: 'All.', evidence: ['S1'] },
  ],
  decision: null,
  steps: [step('Write the callback', 'self', 'agent'), step('Create the app', 'self', 'you'), step('Wait for review', 'public', 'provider')],
  requirements: [], gotchas: [], blockers: [], unknowns: [{ question: 'What fails review?', why: 'To prepare.' }],
  support: { team: 'Acme help', url: 'https://example.com/help', email: '', note: '', evidence: ['S1'] },
  evidence: [{ id: 'S1', kind: 'documented', url: URL_A, quote: 'Review takes 5 business days on average.' }],
});
