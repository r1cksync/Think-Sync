/**
 * Canonical registry of every ThinkSync AI agent.
 * The Python `agents/` service mirrors this list and provides the LangGraph
 * implementation for each slug. Keep both sides in sync.
 */
export interface AgentSpec {
  slug: string;
  name: string;
  category:
    | 'project_management'
    | 'communication'
    | 'crm'
    | 'engineering'
    | 'knowledge'
    | 'people'
    | 'sales'
    | 'support'
    | 'finance'
    | 'compliance'
    | 'analytics'
    | 'productivity'
    | 'meta';
  description: string;
  triggers: Array<
    | 'meeting_finalized'
    | 'action_item_detected'
    | 'key_question_detected'
    | 'sentiment_drop'
    | 'risk_detected'
    | 'manual'
    | 'scheduled'
  >;
  requiredIntegrations: string[];
  defaultEnabled?: boolean;
}

export const AGENT_REGISTRY: AgentSpec[] = [
  // ------------------------------------------------------------------ PM (12)
  { slug: 'jira-ticket-creator', name: 'JIRA Ticket Creator', category: 'project_management', description: 'Drafts and files JIRA issues from action items with acceptance criteria, story points, epic, and assignee.', triggers: ['action_item_detected', 'meeting_finalized'], requiredIntegrations: ['jira'], defaultEnabled: true },
  { slug: 'linear-issue-creator', name: 'Linear Issue Creator', category: 'project_management', description: 'Creates Linear issues with cycle, project, labels, and estimated points.', triggers: ['action_item_detected', 'meeting_finalized'], requiredIntegrations: ['linear'] },
  { slug: 'asana-task-creator', name: 'Asana Task Creator', category: 'project_management', description: 'Creates Asana tasks attached to projects and sections.', triggers: ['action_item_detected'], requiredIntegrations: ['asana'] },
  { slug: 'clickup-task-creator', name: 'ClickUp Task Creator', category: 'project_management', description: 'Generates ClickUp tasks with custom fields and statuses.', triggers: ['action_item_detected'], requiredIntegrations: ['clickup'] },
  { slug: 'monday-item-creator', name: 'Monday.com Item Creator', category: 'project_management', description: 'Adds items to Monday.com boards with column values.', triggers: ['action_item_detected'], requiredIntegrations: ['monday'] },
  { slug: 'trello-card-creator', name: 'Trello Card Creator', category: 'project_management', description: 'Creates Trello cards with checklists and labels.', triggers: ['action_item_detected'], requiredIntegrations: ['trello'] },
  { slug: 'sprint-planner', name: 'Sprint Planner', category: 'project_management', description: 'Reads recurring standups and proposes a balanced sprint plan.', triggers: ['meeting_finalized', 'scheduled'], requiredIntegrations: ['jira'] },
  { slug: 'risk-register-updater', name: 'Risk Register Updater', category: 'project_management', description: 'Detects risks raised in the meeting and appends them to the risk register.', triggers: ['risk_detected', 'meeting_finalized'], requiredIntegrations: ['notion', 'confluence'] },
  { slug: 'roadmap-syncer', name: 'Roadmap Syncer', category: 'project_management', description: 'Updates the public roadmap when scope/dates shift in a planning meeting.', triggers: ['meeting_finalized'], requiredIntegrations: ['notion'] },
  { slug: 'okr-tracker', name: 'OKR Tracker', category: 'project_management', description: 'Maps action items to active OKRs and updates progress.', triggers: ['meeting_finalized'], requiredIntegrations: ['notion'] },
  { slug: 'milestone-detector', name: 'Milestone Detector', category: 'project_management', description: 'Flags decisions that change milestone dates and pushes updates upstream.', triggers: ['meeting_finalized'], requiredIntegrations: ['jira', 'linear'] },
  { slug: 'dependency-mapper', name: 'Dependency Mapper', category: 'project_management', description: 'Identifies cross-team dependencies and creates link relations between issues.', triggers: ['meeting_finalized'], requiredIntegrations: ['jira'] },

  // ------------------------------------------------------ Communication (10)
  { slug: 'slack-summary-poster', name: 'Slack Summary Poster', category: 'communication', description: 'Posts a structured meeting summary to the configured Slack channel.', triggers: ['meeting_finalized'], requiredIntegrations: ['slack'], defaultEnabled: true },
  { slug: 'teams-summary-poster', name: 'Teams Summary Poster', category: 'communication', description: 'Posts the summary to a Microsoft Teams channel via Graph API.', triggers: ['meeting_finalized'], requiredIntegrations: ['microsoft_365'] },
  { slug: 'email-recap-sender', name: 'Email Recap Sender', category: 'communication', description: 'Sends a beautifully formatted email recap via SES to all attendees.', triggers: ['meeting_finalized'], requiredIntegrations: [], defaultEnabled: true },
  { slug: 'follow-up-scheduler', name: 'Follow-up Scheduler', category: 'communication', description: 'Books a follow-up meeting on calendars when one was agreed.', triggers: ['action_item_detected'], requiredIntegrations: ['google_workspace', 'microsoft_365'] },
  { slug: 'thank-you-note-writer', name: 'Thank-you Note Writer', category: 'communication', description: 'Drafts a personalized thank-you note to external attendees.', triggers: ['meeting_finalized'], requiredIntegrations: [] },
  { slug: 'translation-broadcaster', name: 'Translation Broadcaster', category: 'communication', description: 'Translates the summary into selected languages and distributes to regional channels.', triggers: ['meeting_finalized'], requiredIntegrations: ['slack'] },
  { slug: 'broadcast-newsletter', name: 'Broadcast Newsletter', category: 'communication', description: 'Aggregates the week\'s meetings into a Friday digest.', triggers: ['scheduled'], requiredIntegrations: [] },
  { slug: 'silent-attendee-summarizer', name: 'Silent Attendee Summarizer', category: 'communication', description: 'Sends a tailored recap to attendees who joined late or did not speak.', triggers: ['meeting_finalized'], requiredIntegrations: [] },
  { slug: 'cross-meeting-callback', name: 'Cross-meeting Callback', category: 'communication', description: 'When prior commitments are revisited, posts the matching prior context.', triggers: ['meeting_finalized'], requiredIntegrations: [] },
  { slug: 'whatsapp-recap', name: 'WhatsApp Recap', category: 'communication', description: 'Sends a concise WhatsApp recap via Twilio for mobile users.', triggers: ['meeting_finalized'], requiredIntegrations: [] },

  // -------------------------------------------------------------- CRM (6)
  { slug: 'salesforce-call-logger', name: 'Salesforce Call Logger', category: 'crm', description: 'Logs the call to the matching Opportunity/Account, with summary, next steps, and sentiment.', triggers: ['meeting_finalized'], requiredIntegrations: ['salesforce'] },
  { slug: 'hubspot-call-logger', name: 'HubSpot Call Logger', category: 'crm', description: 'Logs the engagement to the matching contact / deal in HubSpot.', triggers: ['meeting_finalized'], requiredIntegrations: ['hubspot'] },
  { slug: 'deal-stage-advancer', name: 'Deal Stage Advancer', category: 'crm', description: 'Suggests deal-stage progression based on call signals (BANT/MEDDIC).', triggers: ['meeting_finalized'], requiredIntegrations: ['salesforce', 'hubspot'] },
  { slug: 'contact-enricher', name: 'Contact Enricher', category: 'crm', description: 'Enriches new contacts pulled from the meeting with Clearbit/Apollo data.', triggers: ['meeting_finalized'], requiredIntegrations: [] },
  { slug: 'lost-deal-postmortem', name: 'Lost Deal Postmortem', category: 'crm', description: 'When a deal flips to closed-lost, generates a structured postmortem from past calls.', triggers: ['manual'], requiredIntegrations: ['salesforce'] },
  { slug: 'champion-detector', name: 'Champion Detector', category: 'crm', description: 'Identifies likely champions in the buying committee and tags contacts.', triggers: ['meeting_finalized'], requiredIntegrations: ['salesforce', 'hubspot'] },

  // ------------------------------------------------------ Engineering (8)
  { slug: 'github-pr-drafter', name: 'GitHub PR Drafter', category: 'engineering', description: 'Drafts a PR description / spec doc for engineering decisions reached in the call.', triggers: ['meeting_finalized'], requiredIntegrations: ['github'] },
  { slug: 'github-issue-creator', name: 'GitHub Issue Creator', category: 'engineering', description: 'Files GitHub issues with reproduction steps and labels.', triggers: ['action_item_detected', 'risk_detected'], requiredIntegrations: ['github'] },
  { slug: 'gitlab-issue-creator', name: 'GitLab Issue Creator', category: 'engineering', description: 'Files GitLab issues with milestones and labels.', triggers: ['action_item_detected'], requiredIntegrations: ['gitlab'] },
  { slug: 'rfc-drafter', name: 'RFC Drafter', category: 'engineering', description: 'Turns a design discussion into a structured RFC ready for review.', triggers: ['meeting_finalized'], requiredIntegrations: ['notion', 'confluence'] },
  { slug: 'incident-postmortem', name: 'Incident Postmortem Writer', category: 'engineering', description: 'For incident review meetings, drafts a 5-whys postmortem.', triggers: ['meeting_finalized'], requiredIntegrations: ['pagerduty', 'notion'] },
  { slug: 'release-notes-writer', name: 'Release Notes Writer', category: 'engineering', description: 'Compiles release notes from sprint review meetings.', triggers: ['meeting_finalized'], requiredIntegrations: ['github'] },
  { slug: 'architecture-diagram-suggester', name: 'Architecture Diagram Suggester', category: 'engineering', description: 'Generates a Mermaid diagram from architecture discussions.', triggers: ['meeting_finalized'], requiredIntegrations: [] },
  { slug: 'tech-debt-cataloger', name: 'Tech Debt Cataloger', category: 'engineering', description: 'Detects mentions of tech debt and adds them to the debt register.', triggers: ['meeting_finalized'], requiredIntegrations: ['jira', 'linear'] },

  // -------------------------------------------------------- Knowledge (6)
  { slug: 'notion-doc-writer', name: 'Notion Doc Writer', category: 'knowledge', description: 'Creates / updates a Notion page with the structured meeting notes.', triggers: ['meeting_finalized'], requiredIntegrations: ['notion'] },
  { slug: 'confluence-doc-writer', name: 'Confluence Doc Writer', category: 'knowledge', description: 'Publishes the recap to a Confluence space.', triggers: ['meeting_finalized'], requiredIntegrations: ['confluence'] },
  { slug: 'glossary-builder', name: 'Glossary Builder', category: 'knowledge', description: 'Detects org-specific jargon and maintains a glossary.', triggers: ['meeting_finalized'], requiredIntegrations: ['notion'] },
  { slug: 'faq-curator', name: 'FAQ Curator', category: 'knowledge', description: 'Promotes recurring key questions to a public FAQ page.', triggers: ['key_question_detected'], requiredIntegrations: ['notion'] },
  { slug: 'knowledge-graph-updater', name: 'Knowledge Graph Updater', category: 'knowledge', description: 'Updates the org\'s entity graph in OpenSearch from speaker-attributed claims.', triggers: ['meeting_finalized'], requiredIntegrations: [] },
  { slug: 'similar-meeting-finder', name: 'Similar Meeting Finder', category: 'knowledge', description: 'Finds the 3 most similar past meetings via vector search and links them.', triggers: ['meeting_finalized'], requiredIntegrations: [] },

  // ----------------------------------------------------------- People (6)
  { slug: 'interview-scorecard-writer', name: 'Interview Scorecard Writer', category: 'people', description: 'Scores candidate signals against rubric and writes ATS scorecard.', triggers: ['meeting_finalized'], requiredIntegrations: [] },
  { slug: 'one-on-one-recap', name: '1:1 Recap', category: 'people', description: 'Private recap for managers; never posted publicly.', triggers: ['meeting_finalized'], requiredIntegrations: [] },
  { slug: 'kudos-broadcaster', name: 'Kudos Broadcaster', category: 'people', description: 'Detects kudos and posts to a #kudos Slack channel.', triggers: ['meeting_finalized'], requiredIntegrations: ['slack'] },
  { slug: 'performance-signal-collector', name: 'Performance Signal Collector', category: 'people', description: 'Aggregates performance signals over time per employee (consent-gated).', triggers: ['meeting_finalized'], requiredIntegrations: [] },
  { slug: 'onboarding-buddy', name: 'Onboarding Buddy', category: 'people', description: 'Sends new hires a checklist and recap after each onboarding session.', triggers: ['meeting_finalized'], requiredIntegrations: [] },
  { slug: 'mentorship-matcher', name: 'Mentorship Matcher', category: 'people', description: 'Suggests mentors based on topics raised by mentees.', triggers: ['scheduled'], requiredIntegrations: [] },

  // ------------------------------------------------------------ Sales (5)
  { slug: 'discovery-coach', name: 'Discovery Call Coach', category: 'sales', description: 'Scores discovery calls against MEDDPICC and suggests next steps.', triggers: ['meeting_finalized'], requiredIntegrations: [] },
  { slug: 'objection-tracker', name: 'Objection Tracker', category: 'sales', description: 'Tracks objections across calls and suggests battlecard updates.', triggers: ['meeting_finalized'], requiredIntegrations: [] },
  { slug: 'pricing-mention-detector', name: 'Pricing Mention Detector', category: 'sales', description: 'Flags pricing pushback and routes to deal desk.', triggers: ['meeting_finalized'], requiredIntegrations: ['slack'] },
  { slug: 'proposal-drafter', name: 'Proposal Drafter', category: 'sales', description: 'Drafts a sales proposal based on discovery findings.', triggers: ['meeting_finalized'], requiredIntegrations: [] },
  { slug: 'mutual-action-plan', name: 'Mutual Action Plan Builder', category: 'sales', description: 'Builds a MAP with the prospect and shares for sign-off.', triggers: ['meeting_finalized'], requiredIntegrations: [] },

  // ---------------------------------------------------------- Support (4)
  { slug: 'zendesk-ticket-creator', name: 'Zendesk Ticket Creator', category: 'support', description: 'Creates Zendesk tickets from customer-call action items.', triggers: ['action_item_detected'], requiredIntegrations: ['zendesk'] },
  { slug: 'intercom-conversation-logger', name: 'Intercom Conversation Logger', category: 'support', description: 'Logs the call summary to the matching Intercom conversation.', triggers: ['meeting_finalized'], requiredIntegrations: ['intercom'] },
  { slug: 'churn-risk-detector', name: 'Churn Risk Detector', category: 'support', description: 'Detects churn signals and alerts CSMs.', triggers: ['sentiment_drop', 'meeting_finalized'], requiredIntegrations: ['slack'] },
  { slug: 'feature-request-collector', name: 'Feature Request Collector', category: 'support', description: 'Aggregates feature requests into a product board.', triggers: ['meeting_finalized'], requiredIntegrations: ['notion'] },

  // ---------------------------------------------------------- Finance (3)
  { slug: 'budget-impact-analyzer', name: 'Budget Impact Analyzer', category: 'finance', description: 'Estimates budget impact of decisions and flags overruns.', triggers: ['meeting_finalized'], requiredIntegrations: [] },
  { slug: 'expense-action-items', name: 'Expense Action Items', category: 'finance', description: 'Files expense-related action items in the finance system.', triggers: ['action_item_detected'], requiredIntegrations: [] },
  { slug: 'contract-clause-extractor', name: 'Contract Clause Extractor', category: 'finance', description: 'Extracts agreed contract terms for legal review.', triggers: ['meeting_finalized'], requiredIntegrations: [] },

  // ------------------------------------------------------- Compliance (3)
  { slug: 'pii-redactor', name: 'PII Redactor', category: 'compliance', description: 'Redacts PII from transcripts using Amazon Comprehend before storage.', triggers: ['meeting_finalized'], requiredIntegrations: [], defaultEnabled: true },
  { slug: 'gdpr-deletion-handler', name: 'GDPR Deletion Handler', category: 'compliance', description: 'Processes data subject deletion requests across stores.', triggers: ['manual'], requiredIntegrations: [] },
  { slug: 'compliance-flagger', name: 'Compliance Flagger', category: 'compliance', description: 'Flags HIPAA/PCI/SOC2 sensitive content for review.', triggers: ['meeting_finalized'], requiredIntegrations: ['slack'] },

  // -------------------------------------------------------- Analytics (4)
  { slug: 'weekly-leadership-digest', name: 'Weekly Leadership Digest', category: 'analytics', description: 'Builds a Monday-morning leadership digest of the week.', triggers: ['scheduled'], requiredIntegrations: [] },
  { slug: 'meeting-cost-estimator', name: 'Meeting Cost Estimator', category: 'analytics', description: 'Computes salary-weighted cost of each meeting.', triggers: ['meeting_finalized'], requiredIntegrations: [] },
  { slug: 'talk-time-equity-monitor', name: 'Talk-time Equity Monitor', category: 'analytics', description: 'Tracks equitable participation across demographics over time.', triggers: ['meeting_finalized'], requiredIntegrations: [] },
  { slug: 'agenda-adherence-scorer', name: 'Agenda Adherence Scorer', category: 'analytics', description: 'Scores how well a meeting stuck to its agenda.', triggers: ['meeting_finalized'], requiredIntegrations: [] },

  // ------------------------------------------------------ Productivity (5)
  { slug: 'calendar-tidier', name: 'Calendar Tidier', category: 'productivity', description: 'Suggests meeting consolidations and cancellations.', triggers: ['scheduled'], requiredIntegrations: ['google_workspace', 'microsoft_365'] },
  { slug: 'focus-time-protector', name: 'Focus Time Protector', category: 'productivity', description: 'Blocks focus time when meeting load exceeds threshold.', triggers: ['scheduled'], requiredIntegrations: ['google_workspace', 'microsoft_365'] },
  { slug: 'auto-decline-conflicts', name: 'Auto-decline Conflicts', category: 'productivity', description: 'Declines low-priority conflicting meetings.', triggers: ['scheduled'], requiredIntegrations: [] },
  { slug: 'pre-meeting-briefer', name: 'Pre-meeting Briefer', category: 'productivity', description: '15 minutes before a meeting, sends a brief with prior context.', triggers: ['scheduled'], requiredIntegrations: [] },
  { slug: 'reading-list-builder', name: 'Reading List Builder', category: 'productivity', description: 'Compiles links / docs mentioned during meetings into a reading list.', triggers: ['meeting_finalized'], requiredIntegrations: [] },

  // -------------------------------------------------------------- Meta (3)
  { slug: 'orchestrator', name: 'Master Orchestrator', category: 'meta', description: 'Top-level LangGraph that decides which agents to fire and in what order.', triggers: ['meeting_finalized'], requiredIntegrations: [], defaultEnabled: true },
  { slug: 'critic', name: 'Quality Critic', category: 'meta', description: 'Reviews other agents\' outputs and rejects low-quality drafts before they ship.', triggers: ['manual'], requiredIntegrations: [], defaultEnabled: true },
  { slug: 'router', name: 'Intent Router', category: 'meta', description: 'Routes ad-hoc user requests in the chat panel to the right specialist agent.', triggers: ['manual'], requiredIntegrations: [], defaultEnabled: true },
];

export const AGENT_BY_SLUG: Record<string, AgentSpec> = Object.fromEntries(
  AGENT_REGISTRY.map((a) => [a.slug, a]),
);

export const TOTAL_AGENTS = AGENT_REGISTRY.length;
