// The Collective's own agreements: every version the app has used, newest first. The PDFs are used word for word;
// the app records the filled-in blanks and each signature next to the exact file signed (its SHA-256).
//
// A person's version is fixed when their deal memo goes out (deal.agreement holds its date). Until then they're on
// the newest one, so a new version reaches everyone who hasn't been sent a memo and never changes anyone who has.
//
// To add a version: put the PDF in web/public/agreements/, and add it at the top of its list. Never edit or remove
// an old entry or its PDF: people signed them.
import { parseJson } from './lib.js';

export const AGREEMENTS = {
  actor: [
    { version: '2026-12-23', key: 'actors_bill_of_rights', name: 'Actor\'s Bill of Rights', title: 'Actor Deal Memo and Actor\'s Bill of Rights Agreement (December 23, 2026)',
      file: '/agreements/actors-bill-of-rights-2026-12-23.pdf', sha256: 'b3c607c3fedc703e98ba3e4c265f259b6ed88cde78f6e0ab393175fe88434e84', lawyerApproved: false },
    { version: '2025-04-08', key: 'actors_bill_of_rights', name: 'Actor\'s Bill of Rights', title: 'Actor Deal Memo and Actor\'s Bill of Rights Agreement (April 8, 2025)',
      file: '/agreements/actors-bill-of-rights-2025-04-08.pdf', sha256: '37681aaf089ce5201c12372e267f525b1b0c7135699d6b2e87b936aa88ea4765', lawyerApproved: true },
  ],
  crew: [
    { version: '2026-12-23', key: 'collaborators_bill_of_rights', name: 'Collaborators Bill of Rights', title: 'Deal Memo and Collaborators Bill of Rights Agreement (December 23, 2026)',
      file: '/agreements/collaborators-bill-of-rights-2026-12-23.pdf', sha256: 'cff365ceaa7eb187f0c1a4c37ff308abd307c668a7bbf4ebb4d03999c3c769a4', lawyerApproved: false },
    { version: '2025-04-08', key: 'sweat_equity', name: 'Sweat Equity Agreement', title: 'Sweat Equity Deal Memo and Sweat Equity Agreement (April 8, 2025)',
      file: '/agreements/sweat-equity-2025-04-08.pdf', sha256: '350892fac02ea92191e3a8b5c9aac1af1f6278ad531151155c7037870da18f6f', lawyerApproved: true },
  ],
};

/** The version new cast and crew get. */
export const DOCUMENTS = { actor: AGREEMENTS.actor[0], crew: AGREEMENTS.crew[0] };

const BEFORE_MEMO = ['Invited', 'Profile complete'];

/** The agreement this person is on. A memo sent before versions were recorded was the April 8, 2025 one. */
export function documentFor(person) {
  const list = AGREEMENTS[person.kind];
  if (BEFORE_MEMO.includes(person.status)) return list[0];
  const version = parseJson(person.deal, {}).agreement || '2025-04-08';
  return list.find((d) => d.version === version) || list[list.length - 1];
}
