document.addEventListener('DOMContentLoaded', () => {
    const message = document.querySelector('[data-auth-message]');
    const showMessage = (text, type = 'error') => {
        if (!message) return;
        message.textContent = text;
        message.dataset.type = type;
        message.hidden = false;
    };
    const authErrorMessage = (error, fallback) => {
        if (error?.message === 'Nome de usuário ou senha inválidos.') return error.message;
        if (error?.message === 'Este nome de usuário já está cadastrado. Escolha outro.') {
            return 'Este nome de usuário já está cadastrado. Escolha outro.';
        }
        return fallback;
    };

    function loginDestination() {
        const requested = new URLSearchParams(location.search).get('redirect');
        if (!requested) return 'esportes.html';
        let destination;
        try {
            destination = new URL(requested, location.href);
        } catch {
            return 'esportes.html';
        }
        const directory = new URL('.', location.href);
        const relativePath = destination.pathname.slice(directory.pathname.length);
        if (destination.origin !== location.origin
            || !destination.pathname.startsWith(directory.pathname)
            || !/^[\w-]+\.html$/i.test(relativePath)
            || ['login.html', 'cadastro.html'].includes(relativePath)) {
            return 'esportes.html';
        }
        return `${relativePath}${destination.search}${destination.hash}`;
    }

    document.querySelectorAll('[data-password-toggle]').forEach(button => {
        button.addEventListener('click', () => {
            const input = document.getElementById(button.dataset.passwordToggle);
            if (!input) return;
            const visible = input.type === 'password';
            input.type = visible ? 'text' : 'password';
            button.textContent = visible ? 'Ocultar' : 'Mostrar';
            button.setAttribute('aria-label', visible ? 'Ocultar senha' : 'Mostrar senha');
            button.setAttribute('aria-pressed', String(visible));
        });
    });

    const clientReady = window.SCOUT_AUTH_READY;
    if (!clientReady) {
        showMessage('Não foi possível abrir o acesso. Atualize a página e tente novamente.');
        return;
    }
    clientReady.catch(() => showMessage('Não foi possível iniciar o acesso. Atualize a página e tente novamente.'));
    document.addEventListener('scout:auth-config-error', () => {
        showMessage('Não foi possível iniciar o acesso. Atualize a página e tente novamente.');
    });

    const loginForm = document.querySelector('[data-login-form]');
    if (loginForm) {
        const query = new URLSearchParams(location.search);
        if (query.has('registered')) {
            showMessage('Conta criada. Entre com seu nome de usuário e senha.', 'success');
        }
        loginForm.addEventListener('submit', async event => {
            event.preventDefault();
            const formData = new FormData(loginForm);
            const username = String(formData.get('username') || '').trim();
            const password = String(formData.get('password') || '');
            if (!username || !password) {
                showMessage('Informe seu nome de usuário e sua senha.');
                return;
            }
            const submit = loginForm.querySelector('[type="submit"]');
            submit.disabled = true;
            try {
                await clientReady;
                const user = await window.scoutAuth.login(username, password);
                window.SCOUT_USER = user;
                location.assign(loginDestination());
            } catch (error) {
                showMessage(authErrorMessage(error, 'Não foi possível entrar. Verifique os dados e tente novamente.'));
            } finally {
                submit.disabled = false;
            }
        });
    }

    const registerForm = document.querySelector('[data-register-form]');
    if (registerForm) {
        registerForm.addEventListener('submit', async event => {
            event.preventDefault();
            const formData = new FormData(registerForm);
            const username = String(formData.get('username') || '').trim();
            const password = String(formData.get('password') || '');
            const confirmPassword = String(formData.get('confirmPassword') || '');
            if (!/^[\p{L}\p{N}._-]{3,30}$/u.test(username.normalize('NFKC'))) {
                showMessage('O nome de usuário deve ter de 3 a 30 caracteres: letras, números, ponto, hífen ou sublinhado.');
                return;
            }
            if (Array.from(password).length < 8 || Array.from(password).length > 128) {
                showMessage('A senha deve ter entre 8 e 128 caracteres.');
                return;
            }
            if (password !== confirmPassword) {
                showMessage('As senhas não coincidem. Confira e tente novamente.');
                return;
            }

            const submit = registerForm.querySelector('[type="submit"]');
            submit.disabled = true;
            try {
                await clientReady;
                await window.scoutAuth.register(username, password);
                registerForm.reset();
                showMessage('Conta criada. Entre com seu nome de usuário e senha.', 'success');
            } catch (error) {
                showMessage(authErrorMessage(error, 'Não foi possível criar a conta. Confira os dados e tente novamente.'));
            } finally {
                submit.disabled = false;
            }
        });
    }

    document.addEventListener('click', async event => {
        const button = event.target.closest('[data-auth-logout]');
        if (!button) return;
        event.preventDefault();
        button.disabled = true;
        try {
            const flushed = await window.scoutFlushPending?.();
            if (flushed === false) {
                throw new Error('A saída foi cancelada porque existem alterações que ainda não foram salvas neste navegador.');
            }
            window.scoutAuth.logout();
            window.scoutDeactivateLocalAccount?.();
            location.replace('login.html');
        } catch (error) {
            button.disabled = false;
            let notice = button.parentElement.querySelector('.auth-logout-error');
            if (!notice) {
                notice = document.createElement('span');
                notice.className = 'auth-logout-error';
                notice.setAttribute('role', 'status');
                button.insertAdjacentElement('afterend', notice);
            }
            notice.textContent = 'Não foi possível sair agora. Tente novamente.';
        }
    });
});
