import {
  DEFAULT_PIPELINE_STATUS,
  DEFAULT_PIPELINE_DESCRIPTION,
  PRODUCTION_ENVIRONMENT
} from "../main-jq9kgsp8.js";
import {
  context
} from "../main-6y76shn5.js";
import"../main-6sabwhac.js";
import"../main-f5yyk58g.js";
import {
  octokit
} from "../main-xbrererw.js";
import {
  getMergeQueueCommitHashes
} from "../main-tjdthdzg.js";
import"../main-yrgete7h.js";
import {
  require_bluebird
} from "../main-tp2xg35n.js";
import {
  HelperInputs
} from "../main-d5wrnkmf.js";
import {
  __toESM
} from "../main-eemg3xgb.js";

// src/helpers/notify-pipeline-complete.ts
var import_bluebird = __toESM(require_bluebird(), 1);
class NotifyPipelineComplete extends HelperInputs {
}
var supersededDescription = (latestSha) => `Finished. The pipeline stays with the newer deployment ${latestSha.slice(0, 7)}, which has not finished.`;
var notifyPipelineComplete = async ({
  context: context2 = DEFAULT_PIPELINE_STATUS,
  description = DEFAULT_PIPELINE_DESCRIPTION,
  environment = PRODUCTION_ENVIRONMENT,
  target_url,
  merge_queue_enabled,
  state = "success",
  sha
}) => {
  const { data: deployments } = await octokit.repos.listDeployments({
    sha,
    environment,
    ...context.repo
  });
  const deployment_id = deployments.find(Boolean)?.id;
  if (!deployment_id)
    return;
  if (sha && state === "success") {
    const {
      data: [latest]
    } = await octokit.repos.listDeployments({
      environment,
      per_page: 1,
      ...context.repo
    });
    if (latest && latest.id !== deployment_id) {
      return octokit.repos.createDeploymentStatus({
        environment,
        deployment_id,
        state,
        description: supersededDescription(latest.sha),
        target_url,
        ...context.repo
      });
    }
  }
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

//# debugId=C659124A39C98EBB64756E2164756E21
