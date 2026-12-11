import {
  DEFAULT_PIPELINE_STATUS
} from "../main-jq9kgsp8.js";
import {
  context
} from "../main-97aqbx24.js";
import"../main-6sabwhac.js";
import"../main-yjnpkc8r.js";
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

// src/helpers/initiate-deployment.ts
var import_bluebird = __toESM(require_bluebird(), 1);

class InitiateDeployment extends HelperInputs {
  sha = "";
  environment = "";
}
var initiateDeployment = async ({
  sha,
  state = "in_progress",
  environment,
  environment_url,
  description,
  target_url,
  context: context2 = DEFAULT_PIPELINE_STATUS,
  merge_queue_enabled,
  payload
}) => {
  const deploymentPayload = payload ? { payload: parsePayload(payload) } : {};
  const { data } = await octokit.repos.createDeployment({
    ref: sha,
    environment,
    auto_merge: false,
    required_contexts: [],
    ...deploymentPayload,
    ...context.repo
  });
  const deployment_id = "ref" in data ? data.id : undefined;
  if (!deployment_id)
    return;
  await octokit.repos.createDeploymentStatus({
    state,
    deployment_id,
    description,
    environment_url,
    target_url,
    ...context.repo
  });
  if (merge_queue_enabled === "true") {
    const mergeQueueCommitHashes = await getMergeQueueCommitHashes();
    return import_bluebird.map(mergeQueueCommitHashes, async (sha) => octokit.repos.createCommitStatus({
      sha,
      context: context2,
      state: "pending",
      description,
      target_url,
      ...context.repo
    }));
  }
};
var parsePayload = (payload) => {
  try {
    return JSON.parse(payload);
  } catch {
    throw new Error(`payload input must be valid JSON: ${payload}`);
  }
};
export {
  InitiateDeployment,
  initiateDeployment
};

//# debugId=ADC54BDB9EE5A44F64756E2164756E21
