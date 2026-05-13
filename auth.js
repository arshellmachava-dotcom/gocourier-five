function switchTab(tab) {
    const loginForm = document.getElementById('login-form');
    const signupForm = document.getElementById('signup-form');
    const tabBtns = document.querySelectorAll('.tab-btn');
    const slider = document.getElementById('tab-slider');
    const title = document.getElementById('auth-title');
    const subtitle = document.getElementById('auth-subtitle');

    if (tab === 'login') {
        loginForm.classList.add('active');
        signupForm.classList.remove('active');
        tabBtns[0].classList.add('active');
        tabBtns[1].classList.remove('active');
        slider.style.transform = 'translateX(0)';
        title.innerText = 'Bem-vindo de volta';
        subtitle.innerText = 'Acesse sua conta para continuar';
    } else {
        loginForm.classList.remove('active');
        signupForm.classList.add('active');
        tabBtns[0].classList.remove('active');
        tabBtns[1].classList.add('active');
        slider.style.transform = 'translateX(100%)';
        slider.style.left = '6px'; // Minor adjustment for padding
        title.innerText = 'Crie sua conta';
        subtitle.innerText = 'Junte-se ao GoCourier hoje mesmo';
    }
}

let userEmail = "";
let isSignUpFlow = false;

async function handleAuth(event, type) {
    event.preventDefault();
    const btn = event.target.querySelector('.submit-btn');
    const originalText = btn.innerText;
    
    userEmail = (type === 'signup') 
        ? document.getElementById('signup-email').value 
        : document.getElementById('login-email').value;
    
    isSignUpFlow = (type === 'signup');

    btn.innerText = 'Processando...';
    btn.disabled = true;
    btn.style.opacity = '0.7';

    try {
        if (isSignUpFlow) {
            const name = document.getElementById('signup-name').value;
            const password = document.getElementById('signup-password').value;
            const role = document.getElementById('signup-role').value;

            // 1. Supabase Auth Signup
            const { error } = await window.supabase.auth.signUp({
                email: userEmail,
                password,
                options: {
                    data: { name, role }
                }
            });

            if (error) throw error;
        } else {
            const password = document.getElementById('login-password').value;

            // 2. Supabase Auth Login
            const { error } = await window.supabase.auth.signInWithPassword({
                email: userEmail,
                password
            });

            if (error) throw error;

            // Forçar envio de código no login também
            await window.supabase.auth.signInWithOtp({ email: userEmail });
        }

        showVerifyUI();

    } catch (error) {
        console.error('Erro na autenticação:', error.message);
        let msg = 'Erro: ' + error.message;
        if (error.message.includes('rate limit')) {
            msg = 'Muitas tentativas. Tente novamente em alguns minutos.';
        } else if (error.message.includes('invalid login credentials')) {
            msg = 'E-mail ou senha incorretos.';
        }
        alert(msg);
        btn.innerText = originalText;
        btn.disabled = false;
        btn.style.opacity = '1';
    }
}

function showVerifyUI() {
    document.getElementById('login-form').style.display = 'none';
    document.getElementById('signup-form').style.display = 'none';
    document.querySelector('.auth-tabs').style.display = 'none';
    document.getElementById('verify-section').style.display = 'block';
    document.getElementById('verify-desc').innerText = `Enviamos um código de 6 dígitos para ${userEmail}. Verifique sua caixa de entrada ou spam.`;
}

async function verifyOTP() {
    const code = document.getElementById('otp-code').value;
    const btn = document.querySelector('#verify-section .submit-btn');
    
    if (code.length !== 6) {
        alert("O código deve ter 6 dígitos.");
        return;
    }

    btn.innerText = 'Verificando...';
    btn.disabled = true;

    try {
        const { data, error } = await window.supabase.auth.verifyOtp({
            email: userEmail,
            token: code,
            type: isSignUpFlow ? 'signup' : 'email'
        });

        if (error) throw error;

        // Get user profile
        let { data: profile, error: profileError } = await window.supabase
            .from('perfis')
            .select('*')
            .eq('id', data.user.id)
            .single();

        // Fallback: create profile if missing
        if (profileError && profileError.code === 'PGRST116') {
            const { user } = data;
            const { error: insertError } = await window.supabase
                .from('perfis')
                .insert({
                    id: user.id,
                    email: user.email,
                    nome: user.user_metadata.name || 'Usuário',
                    role: user.user_metadata.role || 'entregador'
                });
            
            if (!insertError) {
                const { data: newProfile } = await window.supabase.from('perfis').select('*').eq('id', user.id).single();
                profile = newProfile;
            }
        }

        localStorage.setItem('currentUser', JSON.stringify(profile));
        
        if (isSignUpFlow || !profile.profileCompleted) {
            window.location.href = 'quiz.html';
        } else {
            window.location.href = profile.role === 'entregador' ? 'entregador.html' : 'dropshipper.html';
        }

    } catch (error) {
        alert("Erro na verificação: " + error.message);
        btn.innerText = 'Confirmar Código';
        btn.disabled = false;
    }
}

async function resendOTP() {
    try {
        const { error } = await window.supabase.auth.signInWithOtp({ email: userEmail });
        if (error) throw error;
        alert("Novo código enviado para seu e-mail!");
    } catch (error) {
        alert("Erro ao reenviar: " + error.message);
    }
}

// --- Funções de Recuperação de Senha ---

function showForgotUI() {
    document.getElementById('login-form').style.display = 'none';
    document.getElementById('signup-form').style.display = 'none';
    document.querySelector('.auth-tabs').style.display = 'none';
    document.getElementById('forgot-password-section').style.display = 'block';
    document.getElementById('auth-title').innerText = 'Recuperar';
    document.getElementById('auth-subtitle').innerText = 'Enviaremos um link para seu e-mail';
}

async function sendResetLink() {
    const email = document.getElementById('forgot-email').value;
    const btn = document.querySelector('#forgot-password-section .submit-btn');
    
    if (!email) return alert("Por favor, digite seu e-mail.");

    btn.innerText = 'Enviando link...';
    btn.disabled = true;

    try {
        const { error } = await window.supabase.auth.resetPasswordForEmail(email, {
            redirectTo: window.location.origin + window.location.pathname,
        });

        if (error) throw error;
        alert("Link de recuperação enviado! Verifique sua caixa de entrada.");
        location.reload();
    } catch (error) {
        alert("Erro: " + error.message);
        btn.innerText = 'Enviar Link de Recuperação';
        btn.disabled = false;
    }
}

async function updatePassword() {
    const newPassword = document.getElementById('new-password').value;
    const btn = document.querySelector('#new-password-section .submit-btn');
    
    if (newPassword.length < 8) return alert("A senha deve ter no mínimo 8 caracteres.");

    btn.innerText = 'Atualizando...';
    btn.disabled = true;

    try {
        const { error } = await window.supabase.auth.updateUser({ password: newPassword });

        if (error) throw error;
        alert("Senha atualizada com sucesso! Agora você já pode fazer login.");
        window.location.hash = ''; // Limpa o hash
        location.reload();
    } catch (error) {
        alert("Erro ao atualizar: " + error.message);
        btn.innerText = 'Atualizar Senha';
        btn.disabled = false;
    }
}

// Detectar se o usuário veio por um link de recuperação
window.addEventListener('DOMContentLoaded', () => {
    // Supabase coloca o tipo no hash após o login por link
    if (window.location.hash.includes('type=recovery') || window.location.hash.includes('error_code=404')) {
        setTimeout(() => {
            document.getElementById('login-form').style.display = 'none';
            document.getElementById('signup-form').style.display = 'none';
            document.querySelector('.auth-tabs').style.display = 'none';
            document.getElementById('new-password-section').style.display = 'block';
            document.getElementById('auth-title').innerText = "Nova Senha";
            document.getElementById('auth-subtitle').innerText = "Crie uma nova senha segura";
        }, 500);
    }
});

// Add some interaction to inputs
const inputs = document.querySelectorAll('input');
inputs.forEach(input => {
    input.addEventListener('focus', () => {
        input.parentElement.parentElement.classList.add('focused');
    });
    input.addEventListener('blur', () => {
        input.parentElement.parentElement.classList.remove('focused');
    });
});
