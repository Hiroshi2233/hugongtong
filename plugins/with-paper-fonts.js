const { withDangerousMod } = require('@expo/config-plugins')
const fs = require('node:fs')
const path = require('node:path')

/**
 * 把 assets/fonts 里内嵌的字体（思源宋体子集）拷进 Android 工程的 assets/fonts。
 * React Native 的字体加载器按 `fonts/<族名>.otf` / `<族名>_bold.otf` 取字形，
 * 所以 prebuild 后这些文件必须在 android/app/src/main/assets/fonts 下。
 */
module.exports = function withPaperFonts(config) {
  return withDangerousMod(config, [
    'android',
    async (config) => {
      const src = path.join(config.modRequest.projectRoot, 'assets', 'fonts')
      const dest = path.join(
        config.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'assets',
        'fonts',
      )
      if (fs.existsSync(src)) {
        fs.mkdirSync(dest, { recursive: true })
        for (const name of fs.readdirSync(src)) {
          if (!/\.(otf|ttf)$/i.test(name)) continue
          fs.copyFileSync(path.join(src, name), path.join(dest, name))
        }
      }
      return config
    },
  ])
}