import LegalPage, { Section, Text, Points } from './LegalPage';

export default function PrivacyPolicyView({ onBack, onNavigateTerms, isAuthenticated = false }) {
  return (
    <LegalPage
      title="Privacy Policy"
      intro="What Halaqa stores about you, what it does with it, who can see it and how you export or delete it. Written for the application as it is built — every setting named here exists."
      other={{ label: 'Terms of Service', path: '/terms', onNavigate: onNavigateTerms }}
      onBack={onBack}
      isAuthenticated={isAuthenticated}
    >
      <Section title="1. Who runs Halaqa">
        <Text>
          Halaqa is a student project built by a team at 42 Amman for the ft_transcendence module. There is no company behind it. The team operates the service for the duration of the project and its evaluation, and this page describes exactly what the application stores and does with it.
        </Text>
      </Section>

      <Section title="2. What we collect">
        <Text>
          Only what the features you use need:
        </Text>
        <Points>
          <li>
            <strong className="text-[var(--text-primary)]">Account.</strong> Your name, email address and a password, stored hashed and salted and never readable by anyone. If you sign in with Google we store the Google account id and email instead of a password; you can set one later in Settings.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">Profile.</strong> Avatar, tagline, bio, university, major, year, skills, interests, goals and links. Every field is optional. Your profile is visible to other signed-in users.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">Group activity.</strong> The groups you create or join, your role in each, join requests, tasks assigned to you or by you, files you upload, chat messages and who you mention in them.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">Connections.</strong> The people you connect with and the requests you send or receive.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">Settings.</strong> Theme, notification preferences, quiet hours, your presence choice, and — if you turn on two-factor authentication — the shared secret and hashed recovery codes.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">Technical.</strong> A session cookie, and the request logs a web server keeps (address, time, path). No analytics, no advertising identifiers, no tracking pixels.
          </li>
        </Points>
      </Section>

      <Section title="3. How we use it">
        <Text>
          To run the workspace and nothing else: show your groups, deliver chat and tasks, send the notifications you asked for, show your presence to your groups, and keep your account secure. We do not sell, rent or share your data, and we do not build profiles of you.
        </Text>
      </Section>

      <Section title="4. Who can see what">
        <Text>
          Access follows the group and your own settings:
        </Text>
        <Points>
          <li>
            <strong className="text-[var(--text-primary)]">Group content.</strong> Chat, tasks and files of a group are visible only to its current members. Leaving a group ends that access.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">Your email.</strong> Hidden by default. Your connections can see it, and anyone can if you turn on "Show my email" in Settings.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">Presence.</strong> Online, Idle and Do not disturb are shown to your groups and connections. Invisible shows you as offline and is never revealed.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">Leaders.</strong> Group owners and leaders see join requests to their group, including the requester&apos;s name and tagline.
          </li>
        </Points>
      </Section>

      <Section title="5. Cookies and browser storage">
        <Text>
          Signing in sets one httpOnly session cookie; it carries no tracking. Your browser also keeps a few conveniences on your device only — theme, time format, list layout and the focus timer — which never reach anyone else.
        </Text>
      </Section>

      <Section title="6. Retention, export and deletion">
        <Text>
          Your data stays as long as your account exists.
        </Text>
        <Points>
          <li>
            <strong className="text-[var(--text-primary)]">Export.</strong> Settings &gt; Account &gt; Export data gives you a JSON file of your profile, settings, groups, tasks, connections, messages and the list of your files at any time.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">Delete.</strong> Settings &gt; Account &gt; Delete account removes your credentials, Google link, two-factor secret and connections at once, and your name becomes "Deleted account" wherever it appeared. Messages, tasks and files you shared with a group stay in that group without your name, so the group keeps its context. A group you were the only member of is deleted with you.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">Proof required.</strong> Both actions ask you to prove it is you — your password, an authenticator code or a code sent to your email.
          </li>
        </Points>
      </Section>

      <Section title="7. Security">
        <Text>
          Every connection uses HTTPS. Passwords are hashed and salted; recovery codes are hashed and single-use. Two-factor authentication is optional and available to every account. Changing your password signs out every session. Uploads are limited to known file types and 25 MB.
        </Text>
      </Section>

      <Section title="8. Changes and contact">
        <Text>
          When this policy changes, the version and date at the top change with it. Questions, corrections or data requests go through Settings &gt; Support, which reaches the team directly.
        </Text>
      </Section>
    </LegalPage>
  );
}
