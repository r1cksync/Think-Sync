variable "name" { type = string }

# Amazon Transcribe is account-level — there's no resource to provision.
# This module exists to expose the service identifiers so other modules
# can reference them (e.g., custom vocabularies, language models).

resource "aws_transcribe_vocabulary" "thinksync_terms" {
  vocabulary_name = "${var.name}-terms"
  language_code   = "en-US"
  phrases         = ["ThinkSync", "ChatGPT", "LangGraph", "JIRA", "Linear", "Notion", "Slack", "Bedrock", "Kinesis"]
}

output "custom_vocabulary" { value = aws_transcribe_vocabulary.thinksync_terms.vocabulary_name }
