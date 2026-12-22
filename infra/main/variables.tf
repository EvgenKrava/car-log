variable "region" {
  type    = string
  default = "us-east-1"
}

variable "aws_profile" {
  type    = string
  default = "yevhenii"
}

variable "project" {
  type    = string
  default = "carlog"
}

variable "zone_name" {
  type    = string
  default = "onlytools.click"
}

# The new stack first runs beside the CDK one on a test address. Once it is verified and the
# CDK stack is gone, this becomes carlog.onlytools.click.
variable "web_domain" {
  type    = string
  default = "carlog.onlytools.click"
}

variable "dev_origin" {
  type    = string
  default = "http://localhost:5173"
}

variable "openai_apps_challenge" {
  description = "Domain verification token from the OpenAI plugin submission page. Public by design; empty until submission."
  type        = string
  default     = ""
}

variable "reminder_email_from" {
  description = "Sender of reminder emails. Set to \"CarLog <reminders@onlytools.click>\" once AWS grants SES production access; empty keeps the feature off."
  type        = string
  default     = ""
}

variable "api_dist_dir" {
  description = "esbuild output of apps/api (pnpm --filter @carlog/api bundle)"
  type        = string
  default     = "../../apps/api/dist"
}
