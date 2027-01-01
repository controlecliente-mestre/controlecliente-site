(function () {
  const workerPath = '/app/push/worker.js?v=20270101';
  const workerScope = '/app/push/';

  function base64UrlToUint8Array(value) {
    const padding = '='.repeat((4 - (value.length % 4)) % 4);
    const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = window.atob(base64);
    const output = new Uint8Array(raw.length);
    for (let index = 0; index < raw.length; index += 1) {
      output[index] = raw.charCodeAt(index);
    }
    return output;
  }

  function waitForActivation(registration) {
    if (registration.active) return Promise.resolve(registration);
    return new Promise((resolve, reject) => {
      const worker = registration.installing || registration.waiting;
      if (!worker) {
        reject(new Error('O navegador não iniciou o serviço de notificações.'));
        return;
      }
      if (worker.state === 'activated') {
        resolve(registration);
        return;
      }
      worker.addEventListener('statechange', () => {
        if (worker.state === 'activated') resolve(registration);
        if (worker.state === 'redundant') {
          reject(new Error('O serviço de notificações não pôde ser ativado.'));
        }
      });
    });
  }

  function isAppleMobileDevice() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function isInstalledHomeScreenApp() {
    return window.matchMedia('(display-mode: standalone)').matches ||
      navigator.standalone === true;
  }

  window.ccAtivarNotificacoesPush = async function (chavePublica) {
    try {
      if (!('Notification' in window) ||
          !('serviceWorker' in navigator) ||
          !('PushManager' in window)) {
        return JSON.stringify({
          ok: false,
          code: 'nao_suportado',
          message: 'Este navegador não oferece notificações do sistema.',
        });
      }

      if (isAppleMobileDevice() && !isInstalledHomeScreenApp()) {
        return JSON.stringify({
          ok: false,
          code: 'adicionar_tela_inicial',
          message: 'No iPhone ou iPad, primeiro adicione o Controle de Cliente à Tela de Início e abra pelo ícone do aplicativo. Depois, toque novamente em Ativar avisos.',
        });
      }

      if (Notification.permission === 'denied') {
        return JSON.stringify({
          ok: false,
          code: 'permissao_negada',
          message: 'As notificações estão bloqueadas nas configurações do navegador. Libere a permissão para este site e tente novamente.',
        });
      }

      // Este método é chamado somente depois do toque no botão do aplicativo.
      const permission = Notification.permission === 'granted'
        ? 'granted'
        : await Notification.requestPermission();

      if (permission !== 'granted') {
        return JSON.stringify({
          ok: false,
          code: 'permissao_recusada',
          message: 'A permissão para mostrar notificações não foi concedida.',
        });
      }

      const registration = await navigator.serviceWorker.register(
        workerPath,
        { scope: workerScope, updateViaCache: 'none' }
      );
      await waitForActivation(registration);

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: base64UrlToUint8Array(chavePublica),
        });
      }

      return JSON.stringify({
        ok: true,
        subscription: subscription.toJSON(),
        userAgent: navigator.userAgent,
      });
    } catch (error) {
      return JSON.stringify({
        ok: false,
        code: 'falha',
        message: error && typeof error.message === 'string'
          ? error.message
          : 'Não foi possível ativar as notificações neste aparelho.',
      });
    }
  };
})();

  window.ccObterEndpointPushAtual = async function () {
    try {
      if (!('serviceWorker' in navigator)) return '';
      const registration = await navigator.serviceWorker.getRegistration('/app/push/');
      if (!registration || !registration.pushManager) return '';
      const subscription = await registration.pushManager.getSubscription();
      return subscription ? subscription.endpoint : '';
    } catch (_) {
      return '';
    }
  };

window.ccCancelarPushAtual = async function () {
  try {
    if (!('serviceWorker' in navigator)) return true;
    const registration = await navigator.serviceWorker.getRegistration('/app/push/');
    if (!registration || !registration.pushManager) return true;
    const subscription = await registration.pushManager.getSubscription();
    if (!subscription) return true;
    return await subscription.unsubscribe();
  } catch (_) {
    return false;
  }
};
