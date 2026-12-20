const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('@expo/config-plugins');

const DEFAULT_GRADLE_VERSION = '9.9.4';

function withGradleVersion(config, props = {}) {
  const version = props.version || DEFAULT_GRADLE_VERSION;

  return withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const wrapperPath = path.join(
        modConfig.modRequest.platformProjectRoot,
        'gradle',
        'wrapper',
        'gradle-wrapper.properties',
      );

      if (fs.existsSync(wrapperPath)) {
        const contents = fs.readFileSync(wrapperPath, 'utf8');
        const updated = contents.replace(
          /gradle-[0-9.]+-(bin|all)\.zip/,
          `gradle-${version}-$1.zip`,
        );
        if (updated !== contents) {
          fs.writeFileSync(wrapperPath, updated, 'utf8');
        }
      }

      return modConfig;
    },
  ]);
}

module.exports = withGradleVersion;
