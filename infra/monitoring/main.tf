locals {
  notification_channels = length(trimspace(var.notification_email)) == 0 ? [] : [
    google_monitoring_notification_channel.operations_email[0].name
  ]
}

resource "google_monitoring_notification_channel" "operations_email" {
  count        = length(trimspace(var.notification_email)) == 0 ? 0 : 1
  display_name = "ELDERCARE AI operations email"
  type         = "email"

  labels = {
    email_address = var.notification_email
  }
}

resource "google_monitoring_alert_policy" "cloud_run_5xx" {
  display_name = "ELDERCARE AI - Cloud Run 5xx responses"
  combiner     = "OR"
  severity     = "ERROR"

  conditions {
    display_name = "Any 5xx responses in five minutes"

    condition_threshold {
      filter = join(" AND ", [
        "resource.type = \"cloud_run_revision\"",
        "resource.label.service_name = \"${var.cloud_run_service}\"",
        "metric.type = \"run.googleapis.com/request_count\"",
        "metric.label.response_code_class = \"5xx\""
      ])

      comparison      = "COMPARISON_GT"
      threshold_value = 0
      duration        = "60s"

      aggregations {
        alignment_period     = "300s"
        per_series_aligner   = "ALIGN_SUM"
        cross_series_reducer = "REDUCE_SUM"
      }

      trigger {
        count = 1
      }
    }
  }

  notification_channels = local.notification_channels
  alert_strategy {
    auto_close = "1800s"
  }

  documentation {
    mime_type = "text/markdown"
    content   = "A Cloud Run revision for ELDERCARE AI returned one or more HTTP 5xx responses in the rolling five-minute window. Inspect Cloud Run request logs and the structured application log using the X-Request-ID. Do not copy health or identity data into the incident."
  }
}

resource "google_monitoring_alert_policy" "cloud_run_latency" {
  display_name = "ELDERCARE AI - Cloud Run p99 latency"
  combiner     = "OR"
  severity     = "WARNING"

  conditions {
    display_name = "p99 request latency above two seconds"

    condition_threshold {
      filter = join(" AND ", [
        "resource.type = \"cloud_run_revision\"",
        "resource.label.service_name = \"${var.cloud_run_service}\"",
        "metric.type = \"run.googleapis.com/request_latencies\""
      ])

      comparison      = "COMPARISON_GT"
      threshold_value = 2000
      duration        = "300s"

      aggregations {
        alignment_period     = "300s"
        per_series_aligner   = "ALIGN_PERCENTILE_99"
        cross_series_reducer = "REDUCE_MAX"
      }

      trigger {
        count = 1
      }
    }
  }

  notification_channels = local.notification_channels
  alert_strategy {
    auto_close = "1800s"
  }

  documentation {
    mime_type = "text/markdown"
    content   = "The p99 Cloud Run request latency for ELDERCARE AI exceeded two seconds for five minutes. Inspect Cloud Run metrics and request logs before changing instance settings."
  }
}
