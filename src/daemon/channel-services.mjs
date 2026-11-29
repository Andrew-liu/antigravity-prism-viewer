// antigravity-prism-viewer 通道专属本地后端服务懒启停管理器（Omni，无原型 Mixin）
import { OmniServer } from '../../vendor/omni-viewer/omni-server.mjs';

export class ChannelServiceManager {
  constructor({
    rootDir = '',
    getCdp = () => null,
    log = () => {},
    onOmniServerStarted = null,
    omniExecHooks = null,
  } = {}) {
    this._rootDir = rootDir;
    this._getCdp = getCdp;
    this._log = log;
    this._onOmniServerStarted = onOmniServerStarted;
    this._omniExecHooks = omniExecHooks;

    this.omniServer = null;
    this._omniServerPromise = null;
  }

  setRootDir(dir) {
    this._rootDir = dir;
  }

  markStarted() {}

  markStopping() {}

  async ensureOmniServer() {
    if (this.omniServer && this.omniServer.running) return this.omniServer;
    if (this._omniServerPromise) return this._omniServerPromise;
    this._omniServerPromise = (async () => {
      const srv = new OmniServer({ rootDir: this._rootDir, execHooks: this._omniExecHooks });
      await srv.start();
      this.omniServer = srv;
      this._onOmniServerStarted?.(srv);
      return srv;
    })();
    try {
      return await this._omniServerPromise;
    } finally {
      this._omniServerPromise = null;
    }
  }

  async stopOmniServer() {
    if (!this.omniServer) return;
    const oldSrv = this.omniServer;
    this.omniServer = null;
    this._omniServerPromise = null;
    await oldSrv.stop?.().catch?.(() => {});
  }

  async disposeAll() {
    this.markStopping();
    await this.stopOmniServer();
  }
}
