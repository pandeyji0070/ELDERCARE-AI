variable "project_id" {
  description = "Google Cloud project containing the Cloud Run service."
  type        = string
}

variable "region" {
  description = "Cloud Run deployment region."
  type        = string
}

variable "cloud_run_service" {
  description = "Cloud Run service name to monitor."
  type        = string
}

variable "notification_email" {
  description = "Optional operations email for alert notifications. Leave empty to create incidents without email delivery."
  type        = string
  default     = ""
}
