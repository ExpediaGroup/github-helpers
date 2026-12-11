import {
  context
} from "../main-nnwtk8w8.js";
import"../main-6sabwhac.js";
import"../main-36vzaw22.js";
import {
  octokit
} from "../main-fh8gy58w.js";
import {
  HelperInputs
} from "../main-d5wrnkmf.js";

// src/helpers/release-train-comment.ts
var DEFAULT_MARKER = "<!-- release-train-status -->";

class ReleaseTrainComment extends HelperInputs {
  pull_number = "";
  body = "";
}
var listAllComments = async (issue_number) => {
  const comments = [];
  for (let page = 1;; page++) {
    const { data } = await octokit.issues.listComments({ issue_number, per_page: 100, page, ...context.repo });
    comments.push(...data);
    if (data.length < 100)
      return comments;
  }
};
var releaseTrainComment = async ({ pull_number, body, mode = "upsert", marker = DEFAULT_MARKER }) => {
  const issue_number = Number(pull_number);
  const comments = await listAllComments(issue_number);
  const existing = comments.find((comment) => comment.user?.type === "Bot" && comment.body?.includes(marker));
  const fullBody = `${marker}
${body}`;
  if (existing?.body === fullBody)
    return;
  if (existing) {
    return octokit.issues.updateComment({ comment_id: existing.id, body: fullBody, ...context.repo });
  }
  if (mode === "update")
    return;
  return octokit.issues.createComment({ issue_number, body: fullBody, ...context.repo });
};
export {
  ReleaseTrainComment,
  releaseTrainComment
};

//# debugId=6AB7F89F4074378064756E2164756E21
