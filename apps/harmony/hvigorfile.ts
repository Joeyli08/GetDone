import { appTasks } from '@ohos/hvigor-ohos-plugin';

// The version build.sh gives, as the other apps of the same commit have it; a build in DevEco is 0.1.0
// (docs/harmonyos.md#更新).
const version = process.env.GETDONE_VERSION;
const code = process.env.GETDONE_VERSION_CODE;

export default {
  system: appTasks,
  plugins: [],
  config: {
    ohos: {
      overrides: version ? { appOpt: { vendor: 'joeyli08', versionCode: Number(code ?? version.split('.')[2]), versionName: version } } : {},
    },
  },
};
