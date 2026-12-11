import {
  warning
} from "../main-yjnpkc8r.js";
import {
  DEFAULT_PIPELINE_STATUS,
  DEFAULT_PIPELINE_DESCRIPTION,
  PRODUCTION_ENVIRONMENT
} from "../main-jq9kgsp8.js";
import {
  context
} from "../main-97aqbx24.js";
import"../main-6sabwhac.js";
import {
  octokit
} from "../main-rbsrtm83.js";
import {
  getMergeQueueCommitHashes
} from "../main-wppw55kb.js";
import"../main-40aj1qjf.js";
import {
  require_bluebird
} from "../main-es051p88.js";
import {
  HelperInputs
} from "../main-d5wrnkmf.js";
import {
  __toESM
} from "../main-syahy8j8.js";

// src/helpers/notify-pipeline-complete.ts
var import_bluebird = __toESM(require_bluebird(), 1);
class NotifyPipelineComplete extends HelperInputs {
}
var notifyPipelineComplete = async ({
  context: context2 = DEFAULT_PIPELINE_STATUS,
  description = DEFAULT_PIPELINE_DESCRIPTION,
  environment = PRODUCTION_ENVIRONMENT,
  target_url,
  merge_queue_enabled,
  state = "success",
  sha
}) => {
  warning("notify-pipeline-complete is deprecated and will be removed in a future major version. Use the release-train-arrived and release-train-crashed dispatch stages with release-train-comment instead.");
  const { data: deployments } = await octokit.repos.listDeployments({
    sha,
    environment,
    ...context.repo
  });
  const deployment_id = deployments.find(Boolean)?.id;
  if (!deployment_id)
    return;
  await octokit.repos.createDeploymentStatus({
    environment,
    deployment_id,
    state,
    description,
    target_url,
    ...context.repo
  });
  if (merge_queue_enabled === "true") {
    const mergeQueueCommitHashes = await getMergeQueueCommitHashes();
    return import_bluebird.map(mergeQueueCommitHashes, async (sha) => octokit.repos.createCommitStatus({
      sha,
      context: context2,
      state,
      description,
      target_url,
      ...context.repo
    }));
  }
  const { data: pullRequests } = await octokit.pulls.list({
    state: "open",
    per_page: 100,
    ...context.repo
  });
  const commitHashesForOpenPullRequests = pullRequests.map((pullRequest) => pullRequest.head.sha);
  return import_bluebird.map(commitHashesForOpenPullRequests, async (sha) => octokit.repos.createCommitStatus({
    sha,
    context: context2,
    state,
    description,
    target_url,
    ...context.repo
  }));
};
export {
  NotifyPipelineComplete,
  notifyPipelineComplete
};

//# debugId=E8ADBCAA125D315864756E2164756E21
