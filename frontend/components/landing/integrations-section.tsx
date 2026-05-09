'use client';

import { motion } from 'framer-motion';

const INTEGRATIONS = [
  'JIRA', 'Linear', 'Asana', 'ClickUp', 'Monday', 'Trello',
  'Slack', 'Microsoft Teams', 'Discord', 'Zoom', 'Google Meet', 'Webex',
  'GitHub', 'GitLab', 'Bitbucket', 'Notion', 'Confluence', 'Coda',
  'Salesforce', 'HubSpot', 'Pipedrive', 'Close', 'Outreach', 'Apollo',
  'Google Workspace', 'Microsoft 365', 'Dropbox', 'Box', 'Figma', 'Miro',
  'PagerDuty', 'Opsgenie', 'Datadog', 'Sentry', 'Stripe', 'Quickbooks',
  'Zendesk', 'Intercom', 'Freshdesk', 'Twilio',
];

export function IntegrationsSection() {
  return (
    <section id="integrations" className="relative py-32 overflow-hidden">
      <div className="container">
        <div className="mx-auto max-w-3xl text-center mb-16">
          <h2 className="font-display text-4xl md:text-6xl font-bold tracking-tight">
            Plays nicely with <span className="gradient-text">everything.</span>
          </h2>
          <p className="mt-6 text-lg text-muted-foreground">
            40+ first-party integrations, OAuth-ready in two clicks, secrets locked in AWS Secrets Manager.
          </p>
        </div>
        <div className="relative overflow-hidden">
          <div className="flex gap-4 animate-marquee">
            {[...INTEGRATIONS, ...INTEGRATIONS].map((name, i) => (
              <motion.div
                key={`${name}-${i}`}
                whileHover={{ y: -4, scale: 1.05 }}
                className="flex-shrink-0 rounded-2xl glass px-6 py-4 font-medium text-sm"
              >
                {name}
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
