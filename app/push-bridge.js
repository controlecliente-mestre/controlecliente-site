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

  function erroServicoPush() {
    return {
      ok: false,
      code: 'servico_push_indisponivel',
      message: 'O navegador autorizou as notificações, mas não conseguiu concluir o registro no serviço de push. No Android, tente abrir o aplicativo pelo Google Chrome atualizado e confirme que os Serviços do Google Play estão ativos e atualizados. Verifique também a conexão com a internet e tente novamente. O Controle de Cliente continua funcionando normalmente; as mensagens permanecem disponíveis em Conversas.',
    };
  }

  window.ccAtivarNotificacoesPush = async function (chavePublica) {
    let etapa = 'verificar suporte';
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

      if (!navigator.onLine) {
        return JSON.stringify({
          ok: false,
          code: 'sem_conexao',
          message: 'O aparelho está sem conexão com a internet. Conecte-se e tente ativar as notificações novamente.',
        });
      }

      // A permissão é solicitada somente após o toque do cliente.
      etapa = 'solicitar permissão';
      const permission = Notification.permission === 'granted'
        ? 'granted'
        : await Notification.requestPermission();

      if (permission !== 'granted') {
        return JSON.stringify({
          ok: false,
          code: 'permissao_recusada',
          message: 'As notificações do celular não foram ativadas. Sem problema: o aplicativo continua funcionando e as mensagens ficam disponíveis em Conversas.',
        });
      }

      etapa = 'registrar serviço de notificações';
      const registration = await navigator.serviceWorker.register(
        workerPath,
        { scope: workerScope, updateViaCache: 'none' }
      );

      etapa = 'aguardar ativação do serviço';
      await waitForActivation(registration);

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        etapa = 'criar inscrição no serviço de push';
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
      const nomeErro = error && typeof error.name === 'string'
        ? error.name
        : '';
      const mensagemErro = error && typeof error.message === 'string'
        ? error.message
        : '';

      if (etapa === 'criar inscrição no serviço de push' &&
          (nomeErro === 'AbortError' ||
           /registration failed - push service error/i.test(mensagemErro))) {
        return JSON.stringify(erroServicoPush());
      }

      if (etapa === 'registrar serviço de notificações' ||
          etapa === 'aguardar ativação do serviço') {
        return JSON.stringify({
          ok: false,
          code: 'falha_service_worker',
          message: 'O navegador não conseguiu preparar o serviço de notificações. Feche e abra o aplicativo novamente pelo navegador atualizado e tente outra vez. O restante do aplicativo continua funcionando normalmente.',
        });
      }

      return JSON.stringify({
        ok: false,
        code: 'falha',
        message: mensagemErro ||
          'Não foi possível ativar as notificações neste aparelho. O aplicativo continua funcionando normalmente.',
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
