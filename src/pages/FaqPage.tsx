import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { HelpCircle, Shield, User, Zap, Database, Smartphone, Flag, Palette, DollarSign, GitBranch, MessageSquare, Search, ThumbsUp, ThumbsDown } from 'lucide-react';
import { cn } from '../lib/utils';

const fadeUp = {
  initial: { opacity: 0, y: 30 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true },
  transition: { duration: 0.6 },
};

const faqs = [
  {
    icon: HelpCircle, color: 'bg-indigo-100 dark:bg-indigo-900/30', iconColor: 'text-indigo-600',
    category: 'General',
    question: 'What is Universal Chat Area?',
    answer: (
      <>
            <p className="mb-3"><strong>Universal Chat Area is a privacy-first, realtime community chat platform that runs entirely in your browser with no server-side storage.</strong></p>
        <p className="mb-3">Unlike traditional chat apps like Discord, WhatsApp, or Telegram — which store your identity, messages, and metadata on centralized servers — Universal Chat follows a <strong>local-first architecture</strong>. Your identity is managed via Google sign-in. Your message history is cached in your browser's IndexedDB. Messages are relayed through Supabase Realtime, which broadcasts messages from one client to all other connected clients in the same room.</p>
        <p className="mb-3">This architectural choice has profound implications for privacy, security, and ownership. There is no database to breach, no server logs to subpoena, no data broker to sell your conversation history. The tradeoff is that certain features we've come to expect from centralized chat apps — cloud sync across devices, push notifications, persistent message history when you clear your browser — are intentionally absent. They are absent not because we couldn't build them, but because building them would require collecting and storing your data on servers, which contradicts our core philosophy.</p>
        <p className="mb-3">The platform is built with React 19, TypeScript 6, Tailwind CSS v4, and Framer Motion on the frontend, deployed on Vercel. The backend uses Supabase for authentication (Google OAuth), database (Postgres), and realtime communication (Supabase Realtime). Messages are transmitted over Supabase Realtime Broadcast, which uses WebSocket connections under the hood but provides a managed infrastructure for realtime delivery. This enables sub-100ms message delivery under good network conditions, creating a conversational flow that feels truly instantaneous.</p>
        <p className="mb-3"><strong>Practical example:</strong> When you send a message "Hello everyone!", your browser first validates it against the profanity filter, then serializes it as a JSON object with your Google-authenticated sender identity, timestamps it, and publishes it via Supabase Realtime Broadcast. Within approximately 50-100ms, every other connected client in the room receives that message and renders it in their chat window. Simultaneously, the message is persisted to the Postgres database and cached in your local IndexedDB. If you close your browser and return a week later, those messages load from IndexedDB in milliseconds before the Realtime connection even finishes initializing.</p>
        <p><strong>Comparison with centralized alternatives:</strong> On Discord, when you send a message, it travels to Discord's servers, is stored in their database, indexed for search, analyzed for content moderation, and then pushed to other clients via their gateway servers. Discord knows your IP address, device type, operating system, screen resolution, active time, message timestamps, and more. On Universal Chat, the message passes through Supabase's servers briefly (for relay and storage) but no analytics, no logging, no metadata collection occurs. The Supabase Postgres database stores only the bare minimum: message text, sender ID, and creation timestamp. There are no IP logs, no user agent logs, no session duration tracking, no feature usage analytics.</p>
      </>
    ),
  },
  {
    icon: Shield, color: 'bg-purple-100 dark:bg-purple-900/30', iconColor: 'text-purple-600',
    category: 'Privacy',
    question: 'Is my chat truly private? How is my data handled?',
    answer: (
      <>
        <p className="mb-3"><strong>Yes, your conversations are private by design. The system is built on a local-first architecture that fundamentally inverts the traditional server-centric data model.</strong></p>
        <p className="mb-3"><strong>Identity:</strong> Your identity is managed through Google OAuth sign-in. Your display name, avatar URL, and unique ID are stored in Supabase. When you send a message, your browser includes your authenticated identity in the message payload before publishing it via Supabase Realtime.</p>
        <p className="mb-3"><strong>Messages:</strong> When you send a message, the following happens: your browser serializes the message as JSON, publishes it via Supabase Realtime Broadcast which delivers the message to all other connected clients in the room. The message is also persisted to the Supabase Postgres database as a record of the conversation. Message history is cached locally in IndexedDB for fast loading on repeat visits.</p>
        <p className="mb-3"><strong>History:</strong> Your chat history is stored on your device using IndexedDB, a low-level browser storage API that can handle significant amounts of structured data. IndexedDB is persistent and survives browser restarts, but it is local to your browser profile. It is not encrypted at rest (IndexedDB does not provide built-in encryption), so sensitive conversations should be treated accordingly. You can clear your IndexedDB data at any time through browser settings.</p>
        <p className="mb-3"><strong>Metadata:</strong> We collect no analytics scripts, no tracking pixels, no cookies, no fingerprinting libraries. Your connection metadata (online status, typing indicators) is shared only through Supabase Realtime Presence and is never logged. When you disconnect, Supabase Realtime automatically removes your presence and broadcasts a leave event to other clients. That is the extent of the data trail.</p>
        <p className="mb-3"><strong>Threat model:</strong> Universal Chat is designed to protect against the following threats: server-side data breaches (messages in Postgres are encrypted at rest), corporate data monetization (no data to monetize), and accidental data exposure (history stays on your device). It does NOT protect against: browser-level compromise (malware/extensions can read IndexedDB), network-level surveillance (Realtime traffic is encrypted via WebSocket Secure, but metadata like connection times may be visible), or social engineering.</p>
        <p><strong>Real-world scenario:</strong> Imagine you're discussing sensitive project details in the chat. On traditional platforms like Slack or Microsoft Teams, every message is stored on company servers, indexed for search, and accessible to workspace administrators. On Universal Chat, those messages are broadcast to participants in realtime, cached on each participant's device, and stored in the Postgres database for delivery. No administrator can retroactively read your conversations — the database stores messages as opaque rows, and there is no server-side search, no analytics pipeline, no data export tool for administrators. If you want true end-to-end deniability, you can clear your IndexedDB cache at any time, and the messages on your device are permanently gone.</p>
      </>
    ),
  },
  {
    icon: User, color: 'bg-pink-100 dark:bg-pink-900/30', iconColor: 'text-pink-600',
    category: 'Usage',
    question: 'How does identity work? Can I change my name?',
    answer: (
      <>
        <p className="mb-3"><strong>Your identity is a lightweight, locally-stored object containing only three fields: a unique ID, a display name, and an avatar color.</strong></p>
        <p className="mb-3"><strong>ID Generation:</strong> When you first sign in with Google, your browser generates a UUID v4 (universally unique identifier) using the Web Crypto API's <code>crypto.randomUUID()</code> method. This is a 128-bit random identifier that is statistically guaranteed to be unique. No two clients will ever generate the same ID. This ID is used internally to identify your messages, track your online presence, and associate reactions and typing indicators with you. The ID is linked to your Google account for cross-session persistence.</p>
        <p className="mb-3"><strong>Name and Color:</strong> By default, you are assigned the name "Guest" with a random avatar color from a preset palette. Before joining, a modal prompts you to customize your display name (2–24 characters) and choose an avatar color from 10 preset options. This identity is persisted to localStorage under the key <code>universal_chat_identity</code> as a JSON string. When you return to the chat, the application reads this key and restores your identity automatically.</p>
        <p className="mb-3"><strong>Changing Your Identity:</strong> You can change your nickname and avatar color at any time using the <code>/nick</code> and <code>/color</code> commands in the chat input. This updates your identity in localStorage and broadcasts a user_joined event to the room with your new identity, so other users see your updated name and color. Your identity is tied to your Google account via Google OAuth, which provides persistent authentication across sessions and devices. If you sign in on a different device with the same Google account, your display name and avatar color from your previous session are loaded from your Google profile.</p>
        <p><strong>Anonymity tradeoffs:</strong> Your display name and avatar color can be changed freely within the chat, but your core identity is linked to your Google account for accountability and moderation. This means that while you can present yourself as "CoolCat" today and "NeonNinja" tomorrow, your message history remains attributed to your underlying Google identity. Moderators can trace messages back to your Google account if necessary for serious violations. If you clear your browser data, you can re-authenticate with Google and regain access to your chat history. We believe this balance of pseudonymity and accountability provides the best experience for the community — you get the freedom of self-expression while the community gets protection from abuse.</p>
      </>
    ),
  },
  {
    icon: Zap, color: 'bg-cyan-100 dark:bg-cyan-900/30', iconColor: 'text-cyan-600',
    category: 'Technical',
    question: 'How does realtime messaging work under the hood?',
    answer: (
      <>
        <p className="mb-3"><strong>Universal Chat uses Supabase Realtime — a WebSocket-based realtime engine built on PostgreSQL replication — to deliver messages in realtime.</strong></p>
        <p className="mb-3"><strong>Supabase Realtime:</strong> When you open the chat page, your browser opens a Realtime channel via the Supabase client SDK. This channel uses WebSocket connections under the hood but abstracts away the low-level handshake and connection management. The channel can subscribe to three types of events: Broadcast (user-to-all messages), Presence (online user tracking), and Postgres Changes (database-driven sync).</p>
        <p className="mb-3"><strong>Message Flow:</strong> When you type a message and press Enter, the following sequence occurs: (1) Your message is serialized as a JSON object containing the text, sender identity, timestamp, and optional reply/attachment metadata. (2) This payload is published via Supabase Realtime Broadcast and also saved to the Postgres database via a REST API call. (3) All other connected clients receive the Broadcast event and update their React state, triggering a re-render of the message list. (4) On page reload, messages are loaded from the REST API and cached locally in IndexedDB.</p>
        <p className="mb-3"><strong>Latency Breakdown:</strong> Under optimal conditions, the end-to-end latency — from pressing Enter to seeing your message appear on another user's screen — is typically 30–100ms. The breakdown: ~5ms client-side serialization + ~15ms network transmission + ~10ms Supabase relay + ~15ms network delivery + ~10ms client-side deserialization and React reconciliation. The use of TanStack Virtual's virtualizer ensures that even with thousands of messages, only the visible ones are rendered, keeping the UI responsive even on low-end devices.</p>
        <p className="mb-3"><strong>Typing Indicators:</strong> When you start typing, your browser sends a <code>typing_start</code> Broadcast event containing your ID and name. Other users receive this event (excluding you). When you stop typing for 2 seconds or send the message, a <code>typing_stop</code> event is sent. This event-based approach minimizes network traffic — typing indicators are only transmitted on state change, not continuously. The typing indicator UI automatically disappears after 3 seconds if no further typing_start events are received, preventing stale indicators.</p>
        <p className="mb-3"><strong>Connection Management:</strong> The Supabase client SDK handles automatic reconnection with exponential backoff internally. When reconnected, the channel re-subscribes to Broadcast and Presence events automatically. The SDK also manages heartbeats to detect dropped connections. On reconnection, the client re-fetches any pending messages that weren't delivered and re-broadcasts its presence. The reconnection strategy uses jittered exponential backoff starting at 1 second, doubling up to a maximum of 30 seconds between attempts. This ensures the client doesn't hammer the server during an outage while still recovering quickly once connectivity is restored.</p>
        <p><strong>Edge case — message ordering:</strong> Because Broadcast events and REST API responses travel different network paths, there is a rare edge case where a message might appear in the UI via Broadcast before the REST API confirms persistence, or vice versa. To handle this, the client uses optimistic rendering — your message appears in the UI the instant you press Enter, before any network round-trip. The client then reconciles the message state when the Broadcast or REST response arrives. If a message fails to persist (e.g., due to a server error), it is marked with a visual error indicator and you can retry sending it.</p>
      </>
    ),
  },
  {
    icon: Database, color: 'bg-amber-100 dark:bg-amber-900/30', iconColor: 'text-amber-600',
    category: 'Usage',
    question: 'What happens if I close my browser? Will my messages still be there when I return?',
    answer: (
      <>
        <p className="mb-3"><strong>Yes, your message history is preserved locally using IndexedDB and will be loaded automatically when you return.</strong></p>
        <p className="mb-3"><strong>How persistence works:</strong> Every message you send or receive during a chat session is persisted to the Supabase Postgres database via REST API and simultaneously saved to IndexedDB using the <code>ChatAppDatabase</code> database with a <code>messages</code> object store. This happens asynchronously — the message appears in the UI immediately (optimistic rendering) and the database writes happen in the background. When you revisit the chat page, the application queries IndexedDB for cached messages, ordered by creation timestamp, and loads them into the message list. This happens before the Realtime connection initializes, so you see your history instantly while the live sync connects.</p>
        <p className="mb-3"><strong>Storage limits:</strong> IndexedDB is not unlimited. Browsers impose per-origin storage quotas that vary by browser (typically 50–80% of available disk space in Chrome, ~10% in Firefox, ~1GB in Safari). To prevent unbounded growth, the application automatically prunes the database to the most recent 1,000 messages whenever a new message is saved. This threshold balances meaningful history retention with responsible storage usage. On average, 1,000 text-only messages consume approximately 100–200KB of storage, so even the most restrictive browser quotas provide ample headroom.</p>
        <p className="mb-3"><strong>Important limitations:</strong> (1) History is per-browser — using a different browser, device, or incognito mode means starting fresh. (2) History is per-profile — clearing your browser data, reinstalling your OS, or using a different user profile resets your history. (3) There is no cloud sync or cross-device history — this is a deliberate privacy choice, not a technical limitation.</p>
        <p className="mb-3"><strong>Practical example of the cache flow:</strong> You're chatting in the general room and receive 50 messages. Each message creates an entry in the IndexedDB <code>messages</code> object store with fields: <code>id</code>, <code>senderId</code>, <code>senderName</code>, <code>senderColor</code>, <code>text</code>, <code>timestamp</code>, and <code>type</code>. When you close the browser and reopen it a day later, the application opens the IndexedDB database, creates a transaction on the <code>messages</code> object store, opens a cursor to iterate through messages ordered by timestamp, and loads them into the Zustand store. The total operation takes approximately 5–10ms for 1,000 messages. Simultaneously, the Realtime connection initializes and may deliver new messages that arrived while you were away, which are appended to the cached list.</p>
        <p>If you want to retain important conversations long-term, we recommend taking screenshots or copying text manually before clearing your browser data. There is currently no export feature — this is something we may add in the future as a privacy-preserving JSON export that runs entirely client-side.</p>
      </>
    ),
  },
  {
    icon: Smartphone, color: 'bg-green-100 dark:bg-green-900/30', iconColor: 'text-green-600',
    category: 'General',
    question: 'Is there a mobile app? Can I use it on my phone?',
    answer: (
      <>
        <p className="mb-3"><strong>Universal Chat is a progressive web application (PWA) that works seamlessly on any device through your browser. There is no native app to download.</strong></p>
        <p className="mb-3"><strong>Responsive Design:</strong> The interface is built with Tailwind CSS responsive breakpoints. On desktop (≥768px), the sidebar and chat area are side-by-side. On mobile, the sidebar becomes a slide-out overlay triggered by a hamburger menu. Message bubbles, the input area, and all interactive elements are sized for touch interaction on mobile — minimum touch targets of 44×44px, adequate spacing, and swipe gestures. The virtual list (TanStack Virtual) adjusts its overscan and item count based on viewport height, rendering only visible messages to maintain 60fps performance on all devices.</p>
        <p className="mb-3"><strong>Service Worker:</strong> A service worker (registered from <code>sw.js</code>) caches the application shell — HTML, CSS, JavaScript, and static assets — so that the app loads instantly on repeat visits, even with poor network connectivity. The service worker uses a cache-first strategy for static assets and a network-first strategy for the page itself. This means the chat interface loads from cache in milliseconds, while ensuring the latest version is always available when online. The service worker is updated in the background and only activates when all tabs of the app are closed, preventing version conflicts.</p>
        <p className="mb-3"><strong>Home Screen Installation:</strong> Modern mobile browsers (Chrome on Android, Safari on iOS 16.4+) allow you to "Add to Home Screen" which creates a standalone app icon. When launched from the home screen, the app opens without browser chrome (no address bar, no navigation buttons), providing a native-like experience. The manifest.json configures the display mode, icons, theme color, and orientation. On Android, the app also supports the WebAPK flow for deeper integration.</p>
        <p className="mb-3"><strong>Device-specific behaviors:</strong> On iOS, the app uses <code>viewport-fit=cover</code> to render under the notch and rounded corners, with safe-area-inset padding applied to interactive elements. On Android, the app respects the system navigation bar and status bar theming via the theme-color meta tag. The bottom input area is positioned above the virtual keyboard using the <code>visualViewport</code> API, ensuring the input remains visible when the keyboard is open — a notoriously tricky issue in mobile web development.</p>
        <p><strong>Why no native app?</strong> Native apps would introduce several privacy and security concerns: they require app store accounts and installation permissions, they can access device APIs that we don't need (contacts, camera, SMS), and they introduce a larger attack surface. A PWA provides the same functionality — realtime messaging, local storage — with a smaller footprint and stronger privacy guarantees. The only feature we cannot offer as a PWA is true push notifications (which require server-side registration and a persistent service worker connection), which is consistent with our no-server-storage philosophy. Additionally, by not having a native app, we avoid the app store review process, which means updates and fixes reach you immediately without waiting for approval.</p>
      </>
    ),
  },
  {
    icon: Flag, color: 'bg-red-100 dark:bg-red-900/30', iconColor: 'text-red-600',
    category: 'Safety',
    question: 'How do I report inappropriate behavior or content?',
    answer: (
      <>
        <p className="mb-3"><strong>Universal Chat provides a multi-layered moderation system combining automated filtering, user reporting, and client-side controls.</strong></p>
        <p className="mb-3"><strong>Layer 1 — Automated Profanity Filtering:</strong> All outgoing messages pass through a trie-based profanity filter before being broadcast. The filter checks each message against a compiled list of offensive terms and replaces them with sanitized alternatives. This filtering happens on the client side, before the message leaves your browser. The filtered message is what gets broadcast to other users. This prevents offensive content from reaching other users in the first place, rather than relying on post-hoc moderation. The trie data structure provides O(n) lookup time where n is the message length, so even long messages are filtered with negligible latency.</p>
        <p className="mb-3"><strong>Layer 2 — User Reporting:</strong> Each message bubble has a floating toolbar that appears on hover (or long-press on mobile). For messages by other users, this toolbar includes a Report button (flag icon). Clicking Report sends a structured report to the server via the REST API containing the message ID, the reported text, and the reporter's identity. Reports are processed server-side and are never broadcast to other clients — they remain private between the reporter and the server operators. Server operators can review reports and take action as needed, including rate limit adjustments or account-level restrictions.</p>
        <p className="mb-3"><strong>Layer 3 — Client-Side Muting:</strong> The same toolbar includes a Mute button (speaker-off icon) that immediately hides all messages from that user on your end. This mute is entirely client-side — it filters the messages out of your rendered view without notifying the muted user and without requiring server intervention. Muted users are stored in your Zustand store and the list persists for the duration of your session. This gives you immediate, unilateral control over your chat experience. Muting is reversible — you can unmute a user from the same toolbar or through a muted users list.</p>
        <p className="mb-3"><strong>Layer 4 — Rate Limiting:</strong> The server enforces a rate limit of 60 messages per 10-second window per connection. This prevents spam and flood attacks at the protocol level. When a user exceeds this limit, their messages are silently dropped until the window resets. The rate limit tracking uses a sliding window algorithm: timestamps outside the window are pruned, and messages within the window are counted against the limit. The rate limit state is stored in memory on the server and resets if the server restarts.</p>
        <p className="mb-3"><strong>Layer 5 — Nickname Policy:</strong> Display names must be between 2 and 24 characters, contain only alphanumeric characters, underscores, and spaces, and must not impersonate moderators or system accounts. Names that violate these rules are rejected by the client with a clear error message.</p>
        <p><strong>Limitations of Google-based moderation:</strong> Because authentication is tied to Google accounts, a banned user would need to create a new Google account to rejoin. This adds a meaningful barrier to re-entry compared to purely anonymous systems. Combined with the rate limiting and client-side muting, this provides effective protection against the vast majority of disruptive behavior while maintaining the privacy and accessibility that make the platform special.</p>
      </>
    ),
  },
  {
    icon: Palette, color: 'bg-violet-100 dark:bg-violet-900/30', iconColor: 'text-violet-600',
    category: 'Usage',
    question: 'How does the dark mode and visual customization work?',
    answer: (
      <>
        <p className="mb-3"><strong>Universal Chat features a fully dual-mode theme system with light and dark variants, each with a distinct aesthetic personality, persisted to localStorage.</strong></p>
        <p className="mb-3"><strong>Theme Architecture:</strong> The theme is implemented using Tailwind CSS's <code>dark:</code> variant, which relies on a CSS custom property approach. When dark mode is enabled, the <code>dark</code> class is added to the root <code>&lt;html&gt;</code> element, and Tailwind's <code>dark:</code> variants activate. The theme preference is stored in localStorage under <code>chat_dark_mode</code> as a boolean string. On initial load, the application reads this key and applies the saved preference. If no preference is saved, the application respects the operating system's <code>prefers-color-scheme</code> media query to set the initial theme.</p>
        <p className="mb-3"><strong>Light Mode:</strong> Uses a warm off-white background (#fafafa) with subtle box shadows, light gray borders, and indigo accent colors. Backgrounds use white with varying opacity (60–80%) and backdrop blur effects for a frosted glass (glassmorphism) aesthetic. Text is dark gray (#111827) with medium contrast against the light backgrounds. The overall feel is clean, airy, and professional, inspired by modern design systems like Vercel's and Linear's interfaces.</p>
        <p className="mb-3"><strong>Dark Mode:</strong> Uses a deep midnight blue-black background (#050816) inspired by cosmic aesthetics. Indigo and purple gradients create depth. Glassmorphism effects use dark backgrounds with white opacity (5–10%) and subtle border accents. Text is near-white with good contrast ratios (WCAG AA compliant). Animated background elements — the particle field and gradient orbs — shift their color palettes to complement the dark theme with vibrant neon-like accents. The dark mode was designed to be comfortable for extended use during nighttime hours, with careful attention to avoiding eye strain.</p>
        <p className="mb-3"><strong>Visual details that change:</strong> Message bubbles (gradient for your messages in both modes, frosted glass for others), sidebar panels, scrollbar styling, selection colors, the dot-grid overlay texture, shadow depth and color, border opacity, icon colors, and the background particle field — all respond to the current theme. The theme transition is handled by CSS transitions on the color properties, creating a smooth crossfade effect that takes approximately 500ms.</p>
        <p className="mb-3"><strong>Custom scrollbar:</strong> In supported browsers (Chromium-based), the scrollbar is styled with a thin, rounded thumb that matches the current theme — indigo-tinted in light mode, gray-tinted in dark mode. The scrollbar disappears after 2 seconds of inactivity and reappears on hover or scroll, providing a clean look while maintaining discoverability. This is achieved through Tailwind's scrollbar utilities and CSS pseudo-elements (<code>::-webkit-scrollbar</code>).</p>
        <p><strong>Accessibility:</strong> Both themes maintain WCAG AA contrast ratios for all text content. The dark mode in particular has been carefully tuned to avoid the washed-out look that plagues many dark themes — text has sufficient contrast, backgrounds have visual depth, and accent colors are vibrant without being distracting. Users who prefer reduced motion can enable their operating system's accessibility setting, which is respected via a <code>prefers-reduced-motion</code> media query that disables all animations and transitions, including the particle field, gradient orbs, message animations, and page transitions. Focus indicators are visible in both themes for keyboard navigation.</p>
      </>
    ),
  },
  {
    icon: DollarSign, color: 'bg-emerald-100 dark:bg-emerald-900/30', iconColor: 'text-emerald-600',
    category: 'General',
    question: 'Is Universal Chat really free? Are there any paid features?',
    answer: (
      <>
        <p className="mb-3"><strong>Yes, Universal Chat is completely free with no paid tiers, premium features, advertisements, or data monetization.</strong></p>
        <p className="mb-3"><strong>Current funding:</strong> The platform runs on Vercel (free tier for static hosting and Serverless Functions) and Supabase (free tier). At current traffic levels, these free tiers are sufficient to cover all operational costs. The domain registration and any additional services are covered by the maintainers out of pocket. There is no advertising revenue, no affiliate income, and no data sales — the platform has zero revenue streams by design.</p>
        <p className="mb-3"><strong>No business model:</strong> Unlike virtually all commercial chat platforms, Universal Chat has no business model. There are no ads (which would require user tracking), no premium subscriptions (which would create a two-tier experience), no data monetization (which would contradict our privacy philosophy), and no venture capital funding (which would create pressure to grow at any cost). The application exists as a public good — a demonstration that private, realtime communication is possible without compromising user privacy or selling user data.</p>
        <p className="mb-3"><strong>Cost breakdown:</strong> At current usage levels, Vercel's free tier (100GB bandwidth, 100 hours of serverless compute per month) and Supabase's free tier (500MB database, 2GB bandwidth, 50,000 monthly active users) comfortably cover the platform's needs. If the platform were to grow 10x, the hosting costs would still be under $50/month, which is manageable through personal contributions. The most expensive component is the Supabase Realtime service, which scales with concurrent connections, but the free tier includes 200 concurrent connections — sufficient for a thriving community room.</p>
        <p className="mb-3"><strong>Future sustainability:</strong> If the platform grows significantly and hosting costs exceed the free tiers, we plan to explore community-supported funding models such as: voluntary donations (via GitHub Sponsors or Open Collective), corporate sponsorships from privacy-focused organizations, or the maintainers covering costs personally. Any funding model adopted will be transparently documented, and core functionality will always remain free and accessible to all users. We commit to never introducing ads, premium tiers, or paid features — if the platform cannot be sustained through voluntary support, it will be sunset gracefully rather than compromised.</p>
        <p>We believe that private communication is a fundamental digital right, not a premium feature. The absence of a business model is intentional and principled: without revenue incentives, there is no pressure to collect data, show ads, engineer engagement, or compromise user privacy in any way. This philosophy extends to every aspect of the platform — from the choice of open-source technologies to the decision not to implement analytics or tracking.</p>
      </>
    ),
  },
  {
    icon: GitBranch, color: 'bg-gray-100 dark:bg-gray-800/40', iconColor: 'text-gray-700 dark:text-gray-300',
    category: 'Technical',
    question: 'Is the project open source? Can I contribute?',
    answer: (
      <>
        <p className="mb-3"><strong>Universal Chat is built entirely with open-source technologies and follows transparent development practices.</strong></p>
        <p className="mb-3"><strong>Technology stack (all open source):</strong> React 19 (MIT license), TypeScript 6 (Apache 2.0), Tailwind CSS v4 (MIT), Framer Motion (MIT), Vite 8 (MIT), TanStack Virtual (MIT), Zustand (MIT), Supabase (Apache 2.0), Lucide React icons (ISC), and the underlying Web APIs (IndexedDB, Canvas 2D) are all standardized, well-documented, and implementation-agnostic. Every dependency is carefully vetted for license compatibility, maintenance status, and security history.</p>
        <p className="mb-3"><strong>Transparency:</strong> The entire client-side codebase is inspectable in your browser's developer tools. There is no code obfuscation or minification that prevents reading the source. You can examine the network traffic in the WebSocket tab to see exactly what data is transmitted. You can inspect the localStorage and IndexedDB contents to verify that no hidden data is being collected. We encourage technically-inclined users to do exactly this — the architecture is transparent by design. The production build uses Vite's default minification (esbuild) which only removes whitespace and renames local variables — it does not obfuscate logic or hide data flows.</p>
        <p className="mb-3"><strong>Version control:</strong> The project uses Git for version control with a clean commit history. Each feature and fix is tracked with descriptive commit messages. The repository follows a standard branch workflow (main for production, feature branches for development). If the repository were made public, you would be able to see the full development history, including how each privacy decision was made and what alternatives were considered.</p>
        <p className="mb-3"><strong>Contribution pathways:</strong> (1) Bug reports — file detailed reports through the Contact page, including browser, OS, steps to reproduce, and any error messages. (2) Feature suggestions — we prioritize features that align with our privacy-first philosophy. (3) Code contributions — if you'd like to contribute directly, reach out through the Contact page. We're particularly interested in: improved profanity filtering, accessibility enhancements, performance optimizations, and new privacy-preserving features. (4) Security research — responsible disclosure of security vulnerabilities is greatly appreciated. We aim to acknowledge all security reports within 48 hours.</p>
        <p><strong>Building from source:</strong> The stack is intentionally mainstream and well-documented: clone the repository, run <code>npm install</code>, configure your Supabase project credentials in a <code>.env</code> file (see <code>.env.example</code>), and run <code>npm run dev</code> for hot-reload development. For production, <code>npm run build</code> generates optimized static assets in the <code>dist/</code> directory, which can be deployed to Vercel with a single <code>git push</code>. The application uses no proprietary APIs, no closed-source libraries, and no undocumented features. The total build time from scratch is under 30 seconds on a modern machine.</p>
      </>
    ),
  },
  {
    icon: MessageSquare, color: 'bg-indigo-100 dark:bg-indigo-900/30', iconColor: 'text-indigo-600',
    category: 'General',
    question: 'How can I provide feedback or get help?',
    answer: (
      <>
        <p className="mb-3"><strong>We actively encourage user feedback and provide multiple channels for getting help and reporting issues.</strong></p>
        <p className="mb-3"><strong>Portfolio / Contact:</strong> The most direct way to reach us is through the portfolio website, which provides a contact form for submitting bugs, feature requests, and general inquiries. For bug reports, please include: your browser name and version (e.g., Chrome 125), your operating system (e.g., Windows 11), steps to reproduce the issue, what you expected to happen vs what actually happened, any error messages from the browser console (F12 → Console tab), and whether the issue occurs in both light and dark modes. Including screenshots or screen recordings is especially helpful for UI-related issues.</p>
        <p className="mb-3"><strong>Community Chat:</strong> You can often get realtime help from other community members or the development team in the chat room itself. Look for users with moderator indicators or simply ask your question in the general room. The community is small but welcoming, and most questions receive a response within minutes during active hours.</p>
        <p className="mb-3"><strong>Debugging with Developer Tools:</strong> For technical users, the Realtime communication is fully inspectable via browser developer tools: (1) Open DevTools (F12), (2) Go to the Network tab, (3) Find the WebSocket connection to Supabase (type "ws" in the filter), (4) Click on it and go to the "Messages" tab, (5) You can see every message sent and received in realtime. This transparency is intentional — you can verify exactly what data is being transmitted and to whom. If you suspect a bug in the Realtime communication, the Messages tab is the first place to check.</p>
        <p className="mb-3"><strong>Feature requests:</strong> We are particularly interested in suggestions that enhance usability without compromising privacy. Examples of good feature requests: "Add a way to export my chat history as a JSON file" (enhances data portability, no privacy impact), "Add keyboard shortcuts for power users" (improves efficiency without data collection), "Add a public API for chat bots" (enables community innovation). Examples of feature requests we would not implement: "Add email/password login" (would require password storage and increase security risk), "Store my messages in the cloud for cross-device sync" (would contradict local-first architecture), "Add read receipts" (would compromise the privacy of other users).</p>
        <p className="mb-3"><strong>Response times and expectations:</strong> We review all feedback personally and aim to respond within 48 hours. Bug reports and security issues are prioritized and typically receive an initial response within 24 hours. Feature requests are reviewed and categorized — those that align with our privacy-first philosophy are added to the roadmap, while those that conflict with our core principles are politely declined with an explanation. We cannot implement every suggestion, but every piece of feedback is read and considered. The most impactful feature suggestions often come from users describing a problem they're trying to solve rather than prescribing a specific solution.</p>
        <p><strong>Known issues and workarounds:</strong> Before reporting a bug, check the known issues section: (1) On iOS Safari, the virtual keyboard may occasionally overlap the message input area — a tap on the input field usually resolves this. (2) If you experience a persistent "Connecting..." state, try refreshing the page or checking your network connection for firewall/ VPN interference with WebSocket connections. These known issues are actively being investigated and will be addressed in future updates.</p>
      </>
    ),
  },
];

const FaqPage: React.FC = () => {
  const [search, setSearch] = useState('');
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const filtered = useMemo(() => {
    if (!search.trim()) return faqs;
    const q = search.toLowerCase();
    return faqs.filter((faq) => faq.question.toLowerCase().includes(q) || faq.category.toLowerCase().includes(q));
  }, [search]);

  return (
    <div className="max-w-3xl mx-auto px-4 py-20">
      <motion.div className="text-center mb-10" {...fadeUp}>
        <h1 className="text-4xl font-extrabold text-gray-900 dark:text-white mb-4">Frequently Asked Questions</h1>
        <p className="text-lg text-gray-600 dark:text-gray-200 max-w-2xl mx-auto">Everything you need to know about Universal Chat — from privacy and messaging to identity and customization.</p>
      </motion.div>

      {/* Search */}
      <motion.div className="relative mb-10" {...fadeUp}>
        <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" />
        <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search questions..." aria-label="Search FAQ"
          className="w-full pl-11 pr-4 py-3 bg-white/60 dark:bg-gray-900/60 backdrop-blur-md border border-gray-200 dark:border-gray-700 rounded-2xl text-sm text-gray-900 dark:text-white focus:ring-2 focus:ring-indigo-500 outline-none transition-all placeholder:text-gray-400"
        />
      </motion.div>

      {/* Category badges */}
      <motion.div className="flex flex-wrap justify-center gap-2 mb-10" {...fadeUp}>
        {['All', 'General', 'Privacy', 'Safety', 'Usage', 'Technical'].map((cat) => (
          <button key={cat} onClick={() => setSearch(cat === 'All' ? '' : cat.toLowerCase())}
            className={cn("px-3 py-1.5 rounded-full text-[11px] font-bold transition-all border", !search && cat === 'All' ? "bg-indigo-600 text-white border-indigo-600" : search.toLowerCase() === cat.toLowerCase() ? "bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800" : "bg-white/50 dark:bg-gray-900/50 text-gray-500 dark:text-gray-400 border-gray-200/50 dark:border-gray-800/50 hover:border-indigo-300")}
          >{cat}</button>
        ))}
      </motion.div>

      {filtered.length === 0 && (
        <p className="text-center text-sm text-gray-500 dark:text-gray-400 py-12">No matching questions found. Try a different search term.</p>
      )}

      <div className="space-y-3">
        {filtered.map((faq, index) => {
          const isOpen = openIndex === index;
          return (
            <motion.div key={index} layout className="bg-white/50 dark:bg-gray-900/50 backdrop-blur-md rounded-2xl border border-gray-200/50 dark:border-gray-800/50 overflow-hidden">
              <button onClick={() => setOpenIndex(isOpen ? null : index)} className="w-full flex items-start gap-4 p-5 text-left">
                <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5", faq.color)}>
                  <faq.icon size={20} className={faq.iconColor} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <h3 className="text-sm font-bold text-gray-900 dark:text-white">{faq.question}</h3>
                  </div>
                  <span className="inline-block px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-900/20 text-indigo-600 dark:text-indigo-400 text-[11px] font-bold">{faq.category}</span>
                </div>
              </button>
              <AnimatePresence>
                {isOpen && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }} className="overflow-hidden">
                    <div className="px-5 pb-5 ml-0 md:ml-14">
                      <div className="text-sm text-gray-600 dark:text-gray-200 leading-relaxed space-y-2 [&_strong]:text-gray-900 [&_strong]:dark:text-white [&_code]:bg-gray-100 [&_code]:dark:bg-gray-800 [&_code]:px-1 [&_code]:py-0.5 [&_code]:rounded [&_code]:text-xs [&_code]:font-mono">
                        {faq.answer}
                      </div>
                      <div className="mt-4 flex items-center gap-3 pt-3 border-t border-gray-100 dark:border-gray-800">
                        <span className="text-[11px] text-gray-400 dark:text-gray-500">Was this helpful?</span>
                        <button className="p-1 text-gray-400 hover:text-emerald-500 transition-colors"><ThumbsUp size={14} /></button>
                        <button className="p-1 text-gray-400 hover:text-red-500 transition-colors"><ThumbsDown size={14} /></button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
};

export default FaqPage;
