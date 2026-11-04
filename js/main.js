const ANON_ENDPOINT = 'https://api.lostact.dev';
const TURNSTILE_SITE_KEY = '0x4AAAAAAFzhmaE88mmy7w-_';
const MAX_MESSAGE_LENGTH = 2000;

document.addEventListener('DOMContentLoaded', function() {
    updateAge();

    initSeasons();

    initNavigation();

    initAnonForm();
});

function updateAge() {
    const ageElement = document.getElementById('age');
    if (!ageElement) return;

    const [birthYear, birthMonth, birthDay] = ageElement.dataset.birthDate.split('-').map(Number);
    const today = new Date();
    let age = today.getFullYear() - birthYear;
    const month = today.getMonth() + 1;

    if (month < birthMonth || (month === birthMonth && today.getDate() < birthDay)) {
        age--;
    }

    ageElement.textContent = age;
}

function initSeasons() {
    if (typeof initSeasonalSystem === 'function') {
        initSeasonalSystem();
    }
}

function initNavigation() {
    if (typeof initNavSystem === 'function') {
        initNavSystem();
    }
}

function initAnonForm() {
    const form = document.getElementById('anon-form');
    if (!form) return;

    const messageInput = form.querySelector('#anon-message');
    const statusEl = document.getElementById('anon-status');
    const submitBtn = form.querySelector('.anon-submit');
    const widgetEl = document.getElementById('anon-turnstile');
    let widgetId = null;

    function setStatus(text, state) {
        statusEl.textContent = text;
        statusEl.className = 'anon-status' + (state ? ' ' + state : '');
    }

    function mountWidget() {
        if (widgetId !== null || !window.turnstile || !widgetEl) return;

        widgetId = window.turnstile.render(widgetEl, {
            sitekey: TURNSTILE_SITE_KEY,
            theme: 'auto',
            action: 'anonymous-message',
            callback: function() {
                setStatus('', '');
            },
            'expired-callback': function() {
                setStatus('Verification expired, please try again.', 'error');
            }
        });
    }

    if (window.turnstile) {
        mountWidget();
    } else {
        window.addEventListener('load', mountWidget, { once: true });
    }

    form.addEventListener('submit', async function(event) {
        event.preventDefault();

        const message = messageInput.value.trim();
        if (!message) {
            setStatus('Please write a message first.', 'error');
            messageInput.focus();
            return;
        }

        if (message.length > MAX_MESSAGE_LENGTH) {
            setStatus('That message is too long.', 'error');
            return;
        }

        if (!window.turnstile || widgetId === null) {
            setStatus('Verification is still loading. Try again in a moment.', 'error');
            return;
        }

        const token = window.turnstile.getResponse(widgetId);
        if (!token) {
            setStatus('Please finish the verification challenge.', 'error');
            return;
        }

        submitBtn.disabled = true;
        setStatus('Sending...', '');

        try {
            const response = await fetch(ANON_ENDPOINT, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    message: message,
                    token: token,
                    website: form.elements.website.value
                })
            });

            if (response.ok) {
                form.reset();
                window.turnstile.reset(widgetId);
                setStatus('Sent anonymously. Thank you!', 'success');
            } else if (response.status === 429) {
                setStatus('Too many messages from here. Please wait a few minutes.', 'error');
                window.turnstile.reset(widgetId);
            } else if (response.status === 403) {
                setStatus('Verification failed. Please try again.', 'error');
                window.turnstile.reset(widgetId);
            } else if (response.status === 413) {
                setStatus('That message is too long.', 'error');
                window.turnstile.reset(widgetId);
            } else {
                setStatus('Could not deliver your message. Please try again later.', 'error');
                window.turnstile.reset(widgetId);
            }
        } catch (error) {
            setStatus('Network error. Check your connection and try again.', 'error');
            if (window.turnstile && widgetId !== null) {
                window.turnstile.reset(widgetId);
            }
        } finally {
            submitBtn.disabled = false;
        }
    });
}
