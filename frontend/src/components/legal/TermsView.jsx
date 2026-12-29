import LegalPage, { Section, Text, Points } from './LegalPage';

export default function TermsView({ onBack, onNavigatePrivacy, isAuthenticated = false }) {
  return (
    <LegalPage
      title="Terms of Service"
      intro="The rules for using Halaqa: your account, groups and roles, what you may post and what happens when an account ends. Short, and written for the application as it is built."
      other={{ label: 'Privacy Policy', path: '/privacy', onNavigate: onNavigatePrivacy }}
      onBack={onBack}
      isAuthenticated={isAuthenticated}
    >
      <Section title="1. What Halaqa is">
        <Text>
          Halaqa is a study-group workspace built by students at 42 Amman as the ft_transcendence project. It is provided free of charge, as it is, for the duration of the project. By creating an account you agree to these terms and to the Privacy Policy.
        </Text>
      </Section>

      <Section title="2. Your account">
        <Text>
          You need one account, with a real email address you control.
        </Text>
        <Points>
          <li>
            <strong className="text-[var(--text-primary)]">Keep it yours.</strong> You are responsible for your password, your two-factor device and your recovery codes. Store the codes somewhere safe; each one works once.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">One person.</strong> Do not share an account or sign in as someone else.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">Age.</strong> Halaqa is for university and coding-school students; you must be at least 16 to use it.
          </li>
        </Points>
      </Section>

      <Section title="3. Groups and roles">
        <Text>
          Every group has one owner and may have leaders and members.
        </Text>
        <Points>
          <li>
            <strong className="text-[var(--text-primary)]">Owner.</strong> Creates the group, edits its settings, decides how people join (open or by request), promotes and demotes leaders, removes anyone, transfers ownership and deletes the group. An owner who wants to leave transfers ownership first.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">Leaders.</strong> Edit the group, approve or reject join requests, manage tasks and remove members. Only the owner can remove a leader.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">Members.</strong> Take part in chat, tasks and files, and can leave at any time.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">Requests.</strong> Asking to join a group shares your name and tagline with its owner and leaders. The request stays pending until one of them answers it.
          </li>
        </Points>
      </Section>

      <Section title="4. Acceptable use">
        <Text>
          Halaqa is a place to study together. You agree not to:
        </Text>
        <Points>
          <li>
            <strong className="text-[var(--text-primary)]">Cheat.</strong> Share live exam questions, proctored test answers or submit another person&apos;s assignment as your own. Working through problems together is what the app is for; passing off someone else&apos;s work is not.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">Harm others.</strong> Harass, threaten or impersonate anyone, or post content that is illegal, hateful or sexually explicit.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">Break things.</strong> Upload malware, probe or overload the service, scrape other users&apos; data, or use the API beyond its documented limits.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">Infringe.</strong> Upload material you have no right to share — lecture recordings, textbooks and papers included.
          </li>
        </Points>
      </Section>

      <Section title="5. Your content">
        <Text>
          Everything you write or upload stays yours.
        </Text>
        <Points>
          <li>
            <strong className="text-[var(--text-primary)]">Licence to the group.</strong> By posting in a group you allow its current members to read, download and discuss that content inside Halaqa, and you allow us to store and display it to them.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">Removal.</strong> Group owners and leaders can remove files from the Files panel. Tasks can be edited or deleted by the people the group rules allow. Chat messages and their attachments cannot be edited or deleted once sent.
          </li>
          <li>
            <strong className="text-[var(--text-primary)]">After you leave.</strong> Content you shared stays in the group so the others keep their context; if you delete your account it stays without your name.
          </li>
        </Points>
      </Section>

      <Section title="6. Ending an account">
        <Text>
          You can delete your account at any time in Settings &gt; Account. We may suspend or delete an account that breaks these terms, after telling the person why, unless the law or the safety of others prevents it. Groups you were the only member of are deleted with your account.
        </Text>
      </Section>

      <Section title="7. No warranty">
        <Text>
          Halaqa is a student project. It is offered as it is, with no promise of availability, accuracy or fitness for a purpose, and the team is not liable for lost data, missed deadlines or grades. Keep copies of anything you cannot afford to lose.
        </Text>
      </Section>

      <Section title="8. Changes and contact">
        <Text>
          If these terms change, the version and date at the top change with them. Questions go through Settings &gt; Support.
        </Text>
      </Section>
    </LegalPage>
  );
}
