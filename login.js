// login.js - Sistema de autenticación para 3 roles

// ===== CONFIGURACIÓN SUPABASE (USA LAS MISMAS CREDENCIALES) =====
const SUPABASE_URL = 'https://tkkdcftpqakuivdpmucq.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRra2RjZnRwcWFrdWl2ZHBtdWNxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQwNzY1OTQsImV4cCI6MjA3OTY1MjU5NH0.71pqCOMBPFCwvvqT8rtBE9sdIMOgtmYL6tzwb-HOEHg';

const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ===== FUNCIONES AUXILIARES =====
function mostrarMensaje(texto, tipo = 'info') {
    const mensajeDiv = document.getElementById('loginMessage');
    mensajeDiv.innerHTML = '';
    
    const alerta = document.createElement('div');
    alerta.className = `alert alert-${tipo} w-100`;
    alerta.role = 'alert';
    alerta.innerHTML = `
        <i class="fas fa-${tipo === 'success' ? 'check-circle' : tipo === 'danger' ? 'exclamation-circle' : 'info-circle'} me-2"></i>
        ${texto}
    `;
    
    mensajeDiv.appendChild(alerta);
    
    // Auto-ocultar mensajes de éxito después de 3 segundos
    if (tipo === 'success') {
        setTimeout(() => {
            alerta.style.opacity = '0';
            alerta.style.transition = 'opacity 0.5s';
            setTimeout(() => alerta.remove(), 500);
        }, 3000);
    }
}

function togglePasswordVisibility(inputId, buttonId) {
    const passwordInput = document.getElementById(inputId);
    const toggleButton = document.getElementById(buttonId);
    
    toggleButton.addEventListener('click', () => {
        const type = passwordInput.getAttribute('type') === 'password' ? 'text' : 'password';
        passwordInput.setAttribute('type', type);
        
        toggleButton.innerHTML = type === 'password' 
            ? '<i class="fas fa-eye"></i>' 
            : '<i class="fas fa-eye-slash"></i>';
    });
}

// ===== MANEJADORES DE EVENTOS =====
document.addEventListener('DOMContentLoaded', () => {
    console.log('🔐 Sistema de login inicializado');
    
    // Verificar si ya hay sesión activa
    verificarSesionActiva();
    
    // Configurar visibilidad de contraseñas
    togglePasswordVisibility('loginPassword', 'toggleLoginPassword');
    togglePasswordVisibility('regPassword', 'toggleRegPassword');
    
    // Formulario de LOGIN
    document.getElementById('formLogin').addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const email = document.getElementById('loginEmail').value.trim();
        const password = document.getElementById('loginPassword').value;
        
        if (!email || !password) {
            mostrarMensaje('Por favor completa todos los campos', 'danger');
            return;
        }
        
        mostrarMensaje('<i class="fas fa-spinner fa-spin me-2"></i>Verificando credenciales...', 'info');
        
        try {
            // Intentar login
            const { data, error } = await supabase.auth.signInWithPassword({
                email: email,
                password: password
            });
            
            if (error) {
                throw error;
            }
            
            // Obtener el rol del usuario desde la tabla profiles
            const { data: profile, error: profileError } = await supabase
                .from('profiles')
                .select('role')
                .eq('id', data.user.id)
                .single();
            
            if (profileError) {
                console.warn('No se pudo obtener el perfil, usando rol por defecto:', profileError);
            }
            
            const rol = profile?.role || 'cliente';
            
            mostrarMensaje(`✅ ¡Bienvenido! Redirigiendo a ${rol}...`, 'success');
            
            // Redirigir según el rol
            setTimeout(() => {
                redirigirPorRol(rol);
            }, 1500);
            
        } catch (error) {
            console.error('Error en login:', error);
            mostrarMensaje(`❌ Error: ${error.message}`, 'danger');
        }
    });
    
    // Formulario de REGISTRO
    document.getElementById('formRegister').addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const nombre = document.getElementById('regNombre').value.trim();
        const telefono = document.getElementById('regTelefono').value.trim();
        const email = document.getElementById('regEmail').value.trim();
        const password = document.getElementById('regPassword').value;
        const direccion = document.getElementById('regDireccion').value.trim();
        
        if (!nombre || !email || !password) {
            mostrarMensaje('Por favor completa los campos obligatorios', 'danger');
            return;
        }
        
        if (password.length < 6) {
            mostrarMensaje('La contraseña debe tener al menos 6 caracteres', 'danger');
            return;
        }
        
        mostrarMensaje('<i class="fas fa-spinner fa-spin me-2"></i>Creando tu cuenta...', 'info');
        
        try {
            // 1. Registrar usuario en Auth
            const { data: authData, error: authError } = await supabase.auth.signUp({
                email: email,
                password: password,
                options: {
                    data: {
                        nombre_completo: nombre,
                        telefono: telefono,
                        direccion: direccion
                    }
                }
            });
            
            if (authError) {
                throw authError;
            }
            
            // 2. Actualizar el perfil con datos adicionales
            // (El trigger handle_new_user ya crea el registro en profiles con rol 'cliente')
            // Ahora actualizamos los campos adicionales
            if (authData.user) {
                const { error: updateError } = await supabase
                    .from('profiles')
                    .update({
                        nombre_completo: nombre,
                        telefono: telefono,
                        direccion: direccion
                    })
                    .eq('id', authData.user.id);
                
                if (updateError) {
                    console.warn('No se pudieron guardar datos adicionales:', updateError);
                }
            }
            
            mostrarMensaje(`✅ ¡Cuenta creada exitosamente! Revisa tu correo para confirmar.`, 'success');
            
            // Cambiar a pestaña de login
            setTimeout(() => {
                document.getElementById('login-tab').click();
                document.getElementById('loginEmail').value = email;
                document.getElementById('formLogin').reset();
                document.getElementById('formRegister').reset();
            }, 2000);
            
        } catch (error) {
            console.error('Error en registro:', error);
            
            if (error.message.includes('already registered')) {
                mostrarMensaje('❌ Este correo ya está registrado. Intenta iniciar sesión.', 'danger');
            } else {
                mostrarMensaje(`❌ Error: ${error.message}`, 'danger');
            }
        }
    });
    
    // Olvidé mi contraseña
    document.getElementById('forgotPassword').addEventListener('click', async (e) => {
        e.preventDefault();
        
        const email = prompt('Ingresa tu correo electrónico para recuperar tu contraseña:');
        if (!email) return;
        
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
            redirectTo: `${window.location.origin}/login.html`
        });
        
        if (error) {
            alert(`Error: ${error.message}`);
        } else {
            alert('✅ Se ha enviado un correo con instrucciones para restablecer tu contraseña.');
        }
    });
});

// ===== FUNCIONES PRINCIPALES =====
async function verificarSesionActiva() {
    const { data: { session } } = await supabase.auth.getSession();
    
    if (session) {
        // Obtener rol del usuario
        const { data: profile } = await supabase
            .from('profiles')
            .select('role')
            .eq('id', session.user.id)
            .single();
        
        const rol = profile?.role || 'cliente';
        
        // Si ya está logueado, redirigir según su rol
        mostrarMensaje(`🔄 Ya tienes una sesión activa. Redirigiendo a ${rol}...`, 'info');
        
        setTimeout(() => {
            redirigirPorRol(rol);
        }, 1000);
    }
}

function redirigirPorRol(rol) {
    switch(rol) {
        case 'admin':
            window.location.href = 'admin.html';
            break;
        case 'empleado':
            window.location.href = 'empleado.html';
            break;
        case 'cliente':
        default:
            window.location.href = 'compras.html';
            break;
    }
}

// ===== FUNCIÓN GLOBAL PARA CERRAR SESIÓN =====
window.cerrarSesion = async function() {
    const { error } = await supabase.auth.signOut();
    if (!error) {
        window.location.href = 'login.html';
    } else {
        console.error('Error cerrando sesión:', error);
    }
};

