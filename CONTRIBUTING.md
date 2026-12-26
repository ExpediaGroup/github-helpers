# Contributing

We'd love to accept your patches and contributions to this project. There are just a few guidelines you need to follow which are described in detail below.

## How To Contribute

### 1. Fork this repo

You should create a fork of this project in your account and work from there. You can create a fork by clicking the fork button in GitHub.

### 2. One feature, one branch

Work for each new feature/issue should occur in its own branch. To create a new branch from the command line:

```shell
git checkout -b my-new-feature
```

where "my-new-feature" describes what you're working on.

### 3. Get set up locally

This script will install all dependencies for local development.

```shell
bun setup
```

### 4. If you are creating a new helper

```shell
bun create-helper
```

### 5. Add tests for any bug fixes or new functionality

All functions must be tested with a unit test. Please follow the existing convention of one exported function per file with a corresponding file to test it. Run tests using `bun test`.

There are also integration tests present in the [workflow](./.github/workflows) directory, which will actually run each Github Action using the code from this repository. This allows you to test your changes right within the pull request you make.

Unfortunately, Github Action projects cannot be run locally. You must rely on the unit and integration tests to run your code.

### 6. Check code style

Before committing, run `bun lint` and `bun format` to apply Oxlint fixes and style the code according to the [.prettierrc.json](./.prettierrc.json).
Generated helper input types and `dist` files do not need to be committed. Pull request checks generate them from source, and releases update them automatically.

### 7. Add documentation for new or updated functionality

Please review all of the .md files in this project to see if they are impacted by your change and update them accordingly.

### 8. Format Commits

This project uses [release-please](https://github.com/googleapis/release-please) for versioning. As such, commits need to follow the format: `<type>(<scope>): <short summary>`. All fields are required.

### 9. Submit Pull Request and describe the change

Push your changes to your branch and open a pull request against the parent repo on GitHub. The project administrators will review your pull request and respond with feedback.

## How Your Contribution Gets Merged

Upon Pull Request submission, your code will be reviewed by the maintainers. They will confirm at least the following:

- Tests run successfully (unit, coverage, integration, style).
- Contribution policy has been followed.

One (human) reviewer will need to sign off on your Pull Request before it can be merged.

### 10. Release

After your change is merged, release-please creates or updates a release pull request containing the changelog, version, generated helper input types, and action distributions. Review and merge that pull request to create the GitHub release and update the major action tag. The workflow uses the built-in `GITHUB_TOKEN` and does not require a personal access token.

To publish the release to the Github Marketplace, follow [these instructions](https://docs.github.com/en/actions/creating-actions/publishing-actions-in-github-marketplace).
