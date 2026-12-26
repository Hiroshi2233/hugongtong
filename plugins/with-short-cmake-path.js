const { withAppBuildGradle } = require('@expo/config-plugins')

module.exports = function withShortCmakePath(config) {
  return withAppBuildGradle(config, (config) => {
    if (config.modResults.contents.includes('buildStagingDirectory')) {
      return config
    }
    const block = `
    externalNativeBuild {
        cmake {
            buildStagingDirectory = file(System.getenv("ZHIKE_CMAKE_STAGING") ?: "$rootDir/../.cmake")
        }
    }
`
    config.modResults.contents = config.modResults.contents.replace(
      /(\n    ndkVersion rootProject\.ext\.ndkVersion\n)/,
      `$1${block}`,
    )
    return config
  })
}
