/**
 * Image captcha for .js-form.has-captcha.
 * Plugs into the template events initialize.rx.captcha / challengesuccess.rx.captcha.
 */
(function () {
  const $ = window.jQuery;
  document.querySelectorAll('form.js-form').forEach(function (form) {
    form.classList.add('has-captcha');
  });
  const REFRESH_ICON =
    '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M20 12a8 8 0 1 1-2.2-5.6M20 4v5h-5"/></svg>';
  const LOADING_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="52" viewBox="0 0 200 52" role="img" aria-label="Код загружается"><rect width="200" height="52" fill="#f8f8f8"/><text x="100" y="31" text-anchor="middle" fill="#999" font-size="13" font-family="Arial, sans-serif">Загрузка…</text></svg>';

  function mount(form) {
    if (form.dataset.captchaMounted === '1') return;
    form.dataset.captchaMounted = '1';

    const fieldId = 'captcha-answer-' + Math.random().toString(36).slice(2, 8);
    const group = document.createElement('div');
    group.className = 'form-group rx-captcha';
    group.innerHTML =
      '<label for="' +
      fieldId +
      '">Код с картинки <span>*</span></label>' +
      '<div class="form-captcha">' +
      '<button type="button" class="rx-captcha-image" aria-label="Другой код" title="Другой код">' +
      LOADING_SVG +
      '</button>' +
      '<button type="button" class="rx-captcha-refresh" aria-label="Другой код">' +
      REFRESH_ICON +
      '</button>' +
      '<input id="' +
      fieldId +
      '" name="captchaAnswer" class="form-control empty" type="text" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="8" required>' +
      '</div>' +
      '<input type="hidden" name="captchaToken" value="">' +
      '<div class="invalid-feedback">Введите код с картинки</div>';

    const anchor = form.querySelector('.form-btn-wrap');
    if (anchor) anchor.parentNode.insertBefore(group, anchor);
    else form.appendChild(group);

    const image = group.querySelector('.rx-captcha-image');
    const refresh = group.querySelector('.rx-captcha-refresh');
    const answer = group.querySelector('[name="captchaAnswer"]');
    const token = group.querySelector('[name="captchaToken"]');
    const feedback = group.querySelector('.invalid-feedback');
    let requestId = 0;
    let ready = false;

    function showMessage(text) {
      feedback.textContent = text;
      group.classList.add('is-invalid');
    }

    function clearMessage() {
      feedback.textContent = 'Введите код с картинки';
      group.classList.remove('is-invalid');
    }

    async function load() {
      const id = ++requestId;
      image.innerHTML = LOADING_SVG;
      try {
        const res = await fetch('/api/captcha', { cache: 'no-store' });
        const data = await res.json();
        if (id !== requestId) return;
        if (!res.ok || !data.token || !data.svg) throw new Error('captcha');
        token.value = data.token;
        token.setAttribute('value', data.token);
        image.innerHTML = data.svg;
        if (!ready) {
          ready = true;
          $(form).trigger('initialize.rx.captcha', [api]);
        }
      } catch (error) {
        if (id !== requestId) return;
        image.innerHTML =
          '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="52" viewBox="0 0 200 52" role="img" aria-label="Не удалось загрузить код"><rect width="200" height="52" fill="#f8f8f8"/><text x="100" y="31" text-anchor="middle" fill="#999" font-size="13" font-family="Arial, sans-serif">Ошибка</text></svg>';
        showMessage('Не удалось загрузить код. Нажмите, чтобы обновить.');
      }
    }

    const api = {
      runChallenge() {
        if (!answer.value.trim() || !token.value) {
          showMessage('Введите код с картинки');
          return;
        }
        $(form).trigger('challengesuccess.rx.captcha');
      },
      reset() {
        answer.value = '';
        answer.classList.add('empty');
        load();
      },
      reportValidity(ok) {
        if (ok) clearMessage();
        else showMessage('Неверный код. Введите новый');
      },
    };

    image.addEventListener('click', function () {
      clearMessage();
      api.reset();
    });
    refresh.addEventListener('click', function () {
      clearMessage();
      api.reset();
    });
    answer.addEventListener('input', clearMessage);

    load();
  }

  function scan() {
    document.querySelectorAll('form.js-form.has-captcha').forEach(mount);
  }

  let scheduled = false;
  function scheduleScan() {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(function () {
      scheduled = false;
      scan();
    });
  }

  $(function () {
    scheduleScan();
    new MutationObserver(scheduleScan).observe(document.body, { childList: true, subtree: true });
  });
})();
