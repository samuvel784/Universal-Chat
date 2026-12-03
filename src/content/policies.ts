/**
 * Policy documents shown in the app. Single source for the policy pages, the acceptance
 * screen and the static footer links. `POLICY_CONTENT_VERSION` must equal the server's
 * POLICY_VERSION (server/policy/versions.ts); a test enforces this. Bump both when a
 * material change requires users to accept again.
 */
export const POLICY_CONTENT_VERSION = '2026-11-28';
export const POLICY_EFFECTIVE_DATE = 'November 28, 2026';

export const DAILY_RESET_NOTICE =
  'Your conversations are automatically cleared every day at 3:00 AM IST. Your friends and chat rooms remain available.';

export const SAFETY_NOTICE =
  'Be careful when communicating with people you do not know. Other users may not be who they claim to be. Do not share passwords, OTPs, financial details or sensitive personal information. Avoid suspicious links and report inappropriate behaviour. Universal Chat Area cannot guarantee the identity, intentions or behaviour of other users.';

export type PolicyId = 'terms' | 'privacy' | 'daily-deletion' | 'community-guidelines' | 'safety';

export interface PolicySection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
}

export interface PolicyDoc {
  id: PolicyId;
  title: string;
  /** Route used for the stand-alone page. */
  path: string;
  summary: string;
  sections: PolicySection[];
}

export const POLICIES: PolicyDoc[] = [
  {
    id: 'terms',
    title: 'Terms of Service',
    path: '/terms',
    summary: 'The rules for using Universal Chat Area: what you can expect from us and what we expect from you.',
    sections: [
      {
        heading: 'About the service',
        paragraphs: [
          'Universal Chat Area is a text-based messaging service for friends. You sign in with Google, add friends, and exchange text messages and emoji reactions in the friends-only #general room and in one-to-one conversations with your friends.',
          'The service is text only. Images, video, audio, files and other attachments cannot be sent.',
        ],
      },
      {
        heading: 'Your account',
        bullets: [
          'You sign in with a Google account. We never see or store your Google password.',
          'You are responsible for activity on your account. Tell us through the Support Center if you think someone else is using it.',
          'You must be old enough to enter into these terms where you live, or have the permission of a parent or guardian, and you must meet any minimum age that applies to you under local law.',
          'Give accurate profile information. Do not pretend to be another person.',
        ],
      },
      {
        heading: 'Acceptable use',
        paragraphs: ['You agree to follow the Community Guidelines and the User Safety Guidelines. In particular, you agree not to:'],
        bullets: [
          'harass, bully, threaten or abuse other people;',
          'send spam, scams or malicious links, or contact someone repeatedly after they have asked you to stop;',
          'try to gain access to accounts, data or systems that are not yours, or interfere with how the service works;',
          'use the service for anything unlawful.',
        ],
      },
      {
        heading: 'Messages and daily deletion',
        paragraphs: [
          'Conversations are cleared automatically every day at 3:00 AM Indian Standard Time, as described in the Daily Chat Deletion Policy. Do not rely on Universal Chat Area to keep a permanent record of anything.',
          'You can edit or delete your own messages while they exist. You are responsible for what you send.',
        ],
      },
      {
        heading: 'Moderation and enforcement',
        paragraphs: [
          'We may review reports, limit features, suspend accounts temporarily or end access when the Community Guidelines or these terms are broken or when needed to keep people safe. Where practical we tell the affected person what happened and why, and they can contact us through the Support Center to ask for a review.',
        ],
      },
      {
        heading: 'Availability and our responsibilities',
        paragraphs: [
          'We work to keep the service running, secure and accurate, but we cannot promise it will always be uninterrupted or error free. We may change or discontinue features, and we will give notice of material changes to these terms.',
          'We do not control what other users say or do and we cannot guarantee their identity or intentions. Nothing in these terms removes rights you have under the law that applies to you.',
        ],
      },
      {
        heading: 'Ending your use',
        paragraphs: ['You can stop using the service at any time and can delete your account from your profile page. We may suspend or end access as described above.'],
      },
      {
        heading: 'Changes to these terms',
        paragraphs: ['If we make a material change we will update the version of these policies and ask you to review and accept them again before you continue chatting.'],
      },
    ],
  },
  {
    id: 'privacy',
    title: 'Privacy Policy',
    path: '/privacy',
    summary: 'What we collect, why, who processes it, how long it is kept and how you can ask us to delete it.',
    sections: [
      {
        heading: 'What we collect',
        bullets: [
          'Account details from Google when you sign in: your name, e-mail address and profile picture, plus an internal account ID and a short numeric user ID we create.',
          'Profile details you add: display name, bio, status and avatar.',
          'Social connections: friend requests, friendships, and the people you have blocked or muted.',
          'Chat content: the text of messages you send (including replies and edits), emoji reactions, and unread-message counters.',
          'Safety and support records: reports you submit, support tickets and replies, and moderation actions taken on accounts.',
          'Your acceptance of these policies: the policy version and the time you accepted.',
          'Technical information needed to run the service, such as request times and error records. Our hosting providers also keep standard network logs.',
        ],
      },
      {
        heading: 'Why we use it',
        bullets: [
          'To sign you in, show your profile and connect you with friends.',
          'To deliver messages, reactions and notifications in real time.',
          'To keep the community safe: handling blocks, reports, support requests and account suspensions.',
          'To protect the service from abuse and to fix problems.',
          'To record that you accepted our policies.',
        ],
      },
      {
        heading: 'How sign-in works',
        paragraphs: [
          'You sign in with Google. Google confirms your identity to our server and we create a signed session token that lasts for a limited time. The token is kept in your browser so you stay signed in, and it is removed when you sign out. We never receive your Google password.',
        ],
      },
      {
        heading: 'How messages are handled',
        paragraphs: [
          'Messages are stored on our database so that they can be delivered to the people you are talking to, and they are removed in the automatic daily reset at 3:00 AM IST described in the Daily Chat Deletion Policy. Your browser may also keep a local copy of recent messages to load quickly; you can remove that copy at any time from Settings → Privacy → Clear Chat Cache, and it is removed when you sign out.',
          'Messages are not end-to-end encrypted. They are protected in transit and access to the database is restricted, but our operators and service providers with the necessary access could technically read them. We do not read conversations as a matter of routine.',
        ],
      },
      {
        heading: 'How reports are handled',
        paragraphs: [
          'When you report a message or a person, we keep your report, the category, your optional explanation and a copy of the reported message text as it was at that time. This copy is kept separately from the normal conversation because conversations are deleted every day. Reports are visible only to authorised administrators. The person you report is not told who reported them.',
        ],
      },
      {
        heading: 'How support tickets are handled',
        paragraphs: [
          'Support tickets and the replies on them are visible to you and to authorised administrators. Please do not put passwords or one-time codes in a ticket.',
        ],
      },
      {
        heading: 'How long we keep information',
        bullets: [
          'Chat messages and their reactions: until the next automatic daily reset at 3:00 AM IST.',
          'Account, profile, friendships, blocks and mutes: until you delete your account.',
          'Support tickets: while your account exists, and they are removed when you delete your account.',
          'Reports and moderation records: for as long as needed to protect people and the service and to meet legal obligations, after which they are deleted or de-identified. We may keep limited records of safety actions even after an account is deleted.',
          'Policy acceptance records: while your account exists, and where needed afterwards to show which version applied.',
        ],
      },
      {
        heading: 'Who processes information for us',
        paragraphs: ['We use service providers to run Universal Chat Area. They process information only to provide their services to us:'],
        bullets: [
          'Google, for sign-in.',
          'Supabase, for our database.',
          'Vercel, for hosting the website and server.',
        ],
      },
      {
        heading: 'Sharing',
        paragraphs: [
          'We do not sell your personal information. Your display name, avatar, bio and status are visible to other users. We may disclose information when the law requires it or when needed to protect someone’s safety.',
        ],
      },
      {
        heading: 'Your choices and account deletion',
        bullets: [
          'Edit your profile from the Profile page.',
          'Block or mute people from Settings or from any profile or message.',
          'Clear the chat copy stored in your browser from Settings → Privacy.',
          'Delete your account from the Profile page. This removes your account, profile, friendships, messages and related records from our active database. If you cannot sign in, contact us through the Support Center.',
        ],
      },
      {
        heading: 'What deletion does and does not guarantee',
        paragraphs: [
          'Deleting messages or an account removes the information from our live systems. Copies may remain for a limited time in provider backups and logs until they expire in the normal course, and other people may have copied or screenshotted what you sent. We cannot guarantee that every copy everywhere is erased.',
        ],
      },
      {
        heading: 'Contact',
        paragraphs: ['For privacy questions or requests, open a ticket in the Support Center and choose the Privacy category.'],
      },
    ],
  },
  {
    id: 'daily-deletion',
    title: 'Daily Chat Deletion Policy',
    path: '/daily-deletion',
    summary: 'All conversations are cleared every day at 3:00 AM IST. Accounts, friendships and chat rooms stay.',
    sections: [
      {
        heading: 'The rule',
        paragraphs: [
          'Messages are available until the next scheduled daily reset. All conversations are cleared globally every day at 3:00 AM Indian Standard Time (IST).',
          DAILY_RESET_NOTICE,
        ],
      },
      {
        heading: 'What is cleared',
        bullets: ['Messages in #general and in direct conversations.', 'Reactions on those messages.'],
      },
      {
        heading: 'What stays',
        bullets: [
          'Your account and Google sign-in.',
          'Your friendships. You and your friends still see each other after the reset; your conversation is simply empty.',
          'Chat rooms and direct-conversation links with your friends.',
          'Your profile and settings, and your blocked and muted lists.',
          'Support tickets and safety records. A report keeps its own copy of the reported message so moderators can still review it.',
        ],
      },
      {
        heading: 'After the reset',
        paragraphs: [
          'New conversations can begin immediately after cleanup. If a copy of recent messages is stored in your browser, it is removed when the server reports that a reset happened.',
        ],
      },
      {
        heading: 'What to expect',
        bullets: [
          'Do not use Universal Chat Area as permanent storage. Copy anything you need to keep before the reset.',
          'Other people may keep what you sent, for example by taking a screenshot.',
          'If a reset is delayed because of a technical problem, messages may remain a little longer than 3:00 AM IST. We aim to run it every day, but we cannot promise it will never be late.',
        ],
      },
    ],
  },
  {
    id: 'community-guidelines',
    title: 'Community Guidelines',
    path: '/guidelines',
    summary: 'How we expect everyone to behave, and what happens when someone does not.',
    sections: [
      {
        heading: 'Be respectful',
        paragraphs: ['Universal Chat Area works when people feel comfortable. Treat others the way you would want to be treated.'],
      },
      {
        heading: 'Not allowed',
        bullets: [
          'Harassment and bullying, including insults aimed at a person and encouraging others to target them.',
          'Threats of violence or harm, or content that promotes harming people.',
          'Spam: repeated, unsolicited or mass messages, and flooding the chat.',
          'Impersonation: pretending to be another person, a moderator or an organisation.',
          'Scams and fraud, including asking for money, passwords, codes or personal information under false pretences.',
          'Malicious or deceptive links, and attempts to trick people into installing or opening something harmful.',
          'Unwanted repeated contact after someone has asked you to stop or has blocked you, including using other accounts to get around a block.',
          'Abusive, hateful or sexually explicit behaviour.',
          'Anything unlawful.',
        ],
      },
      {
        heading: 'Tools you control',
        bullets: [
          'Block: stops messaging and friend requests between you and the other person and hides their messages from you. They are not told.',
          'Mute: silences notifications from a friend while you stay connected. You can still read their messages when you open the conversation.',
          'Report: tell our moderators about behaviour that breaks these guidelines.',
        ],
      },
      {
        heading: 'How reporting works',
        paragraphs: [
          'Open the menu on a message or a profile and choose Report. Pick the closest category and add an explanation if it helps. We keep a copy of the reported message because conversations are deleted every day. You can follow the status of your reports in Settings. Statuses are Submitted, Under Review, Action Taken, Resolved and Closed, and they reflect what has actually happened.',
          'Please report in good faith. Deliberately false or repeated reports to target someone are themselves a violation.',
        ],
      },
      {
        heading: 'What we may do',
        paragraphs: ['Depending on how serious the behaviour is and whether it has happened before, moderators may:'],
        bullets: [
          'review a report and decide that no action is needed;',
          'contact the person or give a warning;',
          'suspend an account for a limited time, or until a review is complete;',
          'end access for serious or repeated violations.',
        ],
      },
      {
        heading: 'Questions and appeals',
        paragraphs: ['If your account was suspended and you think it was a mistake, open a ticket in the Support Center. Our administrators record every moderation action so decisions can be checked.'],
      },
    ],
  },
  {
    id: 'safety',
    title: 'User Safety Guidelines',
    path: '/safety',
    summary: 'Practical advice for staying safe when you talk to people online.',
    sections: [
      {
        heading: 'Safety notice',
        paragraphs: [SAFETY_NOTICE],
      },
      {
        heading: 'Protect your information',
        bullets: [
          'Never share passwords, one-time passwords (OTPs), PINs, card or bank details.',
          'Be careful with personal details such as your address, school, workplace or daily routine.',
          'Nobody from Universal Chat Area will ask you for your password or an OTP.',
        ],
      },
      {
        heading: 'Spot warning signs',
        bullets: [
          'Someone you just met pushes you to move to another app, send money, or keep a secret.',
          'A message creates urgency (“act now”, “your account will be closed”) or promises prizes or easy money.',
          'A link looks unusual, uses a shortened address, or asks you to sign in somewhere.',
          'The person’s story changes or they avoid simple questions.',
        ],
      },
      {
        heading: 'If something feels wrong',
        bullets: [
          'Stop replying. You can block the person so they cannot message you.',
          'Report the message or the profile so moderators can look at it.',
          'Raise a Safety concern in the Support Center if you need help.',
          'If you are in danger or a crime has happened, contact your local emergency services or the police first.',
        ],
      },
      {
        heading: 'Our role and yours',
        paragraphs: [
          'We provide blocking, muting, reporting and moderation, and we act on reports. We cannot verify who people really are, and we cannot guarantee what they will do. Staying careful is the most effective protection.',
        ],
      },
    ],
  },
];

export const POLICY_BY_ID: Record<PolicyId, PolicyDoc> = Object.fromEntries(POLICIES.map((p) => [p.id, p])) as Record<PolicyId, PolicyDoc>;
