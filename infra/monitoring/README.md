# ELDERCARE AI Cloud Monitoring

This Terraform configuration creates two Google Cloud Monitoring alert policies for the named Cloud Run service:

- Any 5xx response count during a five-minute alignment window.
- p99 request latency above 2,000 ms for five minutes.

An email notification channel is created only when `notification_email` is supplied. Without it, policies still open incidents in Cloud Monitoring but do not deliver email.

## Apply

Use an operator identity with permission to create Monitoring notification channels and alert policies. Enable the Cloud Monitoring API first.

```bash
terraform init
terraform plan \
  -var="project_id=YOUR_PROJECT_ID" \
  -var="region=YOUR_REGION" \
  -var="cloud_run_service=YOUR_CLOUD_RUN_SERVICE" \
  -var="notification_email=YOUR_OPERATIONS_EMAIL"
terraform apply \
  -var="project_id=YOUR_PROJECT_ID" \
  -var="region=YOUR_REGION" \
  -var="cloud_run_service=YOUR_CLOUD_RUN_SERVICE" \
  -var="notification_email=YOUR_OPERATIONS_EMAIL"
```

To create incident-only policies without email notifications, omit the `notification_email` argument. Confirm a test notification arrives before relying on email alerting. Keep log access restricted and do not include care-record or identity information in incident notes.
