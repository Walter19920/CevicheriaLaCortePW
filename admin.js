// admin.js
const SUPABASE_URL = 'https://tkkdcftpqakuivdpmucq.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRra2RjZnRwcWFrdWl2ZHBtdWNxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQwNzY1OTQsImV4cCI6MjA3OTY1MjU5NH0.71pqCOMBPFCwvvqT8rtBE9sdIMOgtmYL6tzwb-HOEHg';

const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// Variables globales
let currentUser = null;
let charts = {};

// Inicialización
document.addEventListener('DOMContentLoaded', async () => {
    console.log('🚀 Admin inicializando...');
    
    await verificarAutenticacion();
    inicializarNavegacion();
    mostrarFecha();
    await cargarDashboard();
});

// ===== AUTENTICACIÓN =====
async function verificarAutenticacion() {
    const { data: { session } } = await supabase.auth.getSession();
    
    if (!session) {
        window.location.href = 'login.html';
        return;
    }
    
    currentUser = session.user;
    
    // Verificar si es admin
    const { data: perfil } = await supabase
        .from('profiles')
        .select('role, nombre_completo, email')
        .eq('id', currentUser.id)
        .single();
    
    if (!perfil || perfil.role !== 'admin') {
        alert('Acceso denegado. Solo administradores.');
        window.location.href = 'login.html';
        return;
    }
    
    document.getElementById('userEmail').textContent = perfil.email;
    document.getElementById('userName').textContent = perfil.nombre_completo || 'Administrador';
}

// ===== NAVEGACIÓN =====
function inicializarNavegacion() {
    // Botones del sidebar
    document.querySelectorAll('.nav-link[data-section]').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            
            // Remover active de todos
            document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
            document.querySelectorAll('.section-content').forEach(s => s.classList.remove('active'));
            
            // Agregar active al clickeado
            link.classList.add('active');
            const section = link.getAttribute('data-section');
            document.getElementById(`${section}Section`).classList.add('active');
            document.getElementById('sectionTitle').textContent = link.textContent.trim();
            
            // Cargar datos de la sección
            cargarSeccion(section);
        });
    });
    
    // Botón cerrar sesión
    document.getElementById('logoutBtn').addEventListener('click', async () => {
        await supabase.auth.signOut();
        window.location.href = 'login.html';
    });
}

// ===== DASHBOARD =====
async function cargarDashboard() {
    await cargarMetricas();
    await crearGraficos();
    await cargarUltimosPedidos();
}

async function cargarMetricas() {
    try {
        const hoy = new Date().toISOString().split('T')[0];
        const inicioMes = new Date();
        inicioMes.setDate(1);
        const inicioMesStr = inicioMes.toISOString().split('T')[0];
        
        // Ventas hoy
        const { data: pedidosHoy } = await supabase
            .from('pedidos')
            .select('total')
            .gte('created_at', hoy)
            .neq('estado', 'cancelado');
        
        const ventasHoy = pedidosHoy?.reduce((sum, p) => sum + parseFloat(p.total || 0), 0) || 0;
        document.getElementById('ventasHoy').textContent = `S/ ${ventasHoy.toFixed(2)}`;
        document.getElementById('pedidosHoy').textContent = pedidosHoy?.length || 0;
        
        // Ingresos mes
        const { data: pedidosMes } = await supabase
            .from('pedidos')
            .select('total')
            .gte('created_at', inicioMesStr)
            .neq('estado', 'cancelado');
        
        const ingresosMes = pedidosMes?.reduce((sum, p) => sum + parseFloat(p.total || 0), 0) || 0;
        document.getElementById('ingresosMes').textContent = `S/ ${ingresosMes.toFixed(2)}`;
        
        // Total usuarios
        const { data: usuarios } = await supabase
            .from('profiles')
            .select('id');
        
        document.getElementById('totalUsuarios').textContent = usuarios?.length || 0;
        
    } catch (error) {
        console.error('Error cargando métricas:', error);
    }
}

async function crearGraficos() {
    // Destruir gráficos existentes
    Object.values(charts).forEach(chart => chart?.destroy());
    
    // Gráfico de ventas
    const ventasCtx = document.getElementById('ventasChart').getContext('2d');
    charts.ventas = new Chart(ventasCtx, {
        type: 'bar',
        data: {
            labels: ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'],
            datasets: [{
                label: 'Ventas (S/)',
                data: [1200, 1900, 1500, 2200, 1800, 2500, 2100],
                backgroundColor: 'rgba(54, 162, 235, 0.5)',
                borderColor: 'rgba(54, 162, 235, 1)',
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: value => 'S/ ' + value
                    }
                }
            }
        }
    });
    
    // Gráfico de estados
    const estadosCtx = document.getElementById('estadosChart').getContext('2d');
    charts.estados = new Chart(estadosCtx, {
        type: 'doughnut',
        data: {
            labels: ['Pendiente', 'En preparación', 'Listo', 'Entregado', 'Cancelado'],
            datasets: [{
                data: [5, 3, 2, 15, 1],
                backgroundColor: [
                    '#ffc107',
                    '#0dcaf0',
                    '#0d6efd',
                    '#198754',
                    '#dc3545'
                ]
            }]
        }
    });
}

async function cargarUltimosPedidos() {
    try {
        const { data: pedidos } = await supabase
            .from('pedidos')
            .select(`
                id,
                total,
                estado,
                created_at,
                profiles:user_id (email)
            `)
            .order('created_at', { ascending: false })
            .limit(10);
        
        const tbody = document.getElementById('ultimosPedidosBody');
        tbody.innerHTML = '';
        
        pedidos?.forEach(pedido => {
            const fila = document.createElement('tr');
            fila.innerHTML = `
                <td>${pedido.id.substring(0, 8)}...</td>
                <td>${pedido.profiles?.email || 'Cliente'}</td>
                <td>S/ ${parseFloat(pedido.total).toFixed(2)}</td>
                <td><span class="badge bg-estado-${pedido.estado}">${pedido.estado}</span></td>
                <td>${new Date(pedido.created_at).toLocaleDateString('es-PE')}</td>
                <td>
                    <button class="btn btn-sm btn-outline-primary" onclick="mostrarModalEstado('${pedido.id}')">
                        <i class="bi bi-pencil"></i>
                    </button>
                </td>
            `;
            tbody.appendChild(fila);
        });
        
    } catch (error) {
        console.error('Error cargando últimos pedidos:', error);
    }
}

// ===== CARGAR SECCIONES =====
async function cargarSeccion(seccion) {
    switch(seccion) {
        case 'pedidos':
            await cargarTodosPedidos();
            break;
        case 'usuarios':
            await cargarTodosUsuarios();
            break;
        case 'empleados':
            await cargarTodosEmpleados();
            break;
        case 'productos':
            await cargarTodosProductos();
            break;
    }
}

// Función pública para cargar pedidos
window.cargarPedidos = async function() {
    await cargarTodosPedidos();
};

async function cargarTodosPedidos() {
    try {
        const { data: pedidos } = await supabase
            .from('pedidos')
            .select(`
                id,
                total,
                estado,
                created_at,
                profiles:user_id (email)
            `)
            .order('created_at', { ascending: false });
        
        const tbody = document.getElementById('pedidosBody');
        tbody.innerHTML = '';
        
        pedidos?.forEach(pedido => {
            const fila = document.createElement('tr');
            fila.innerHTML = `
                <td>${pedido.id.substring(0, 8)}...</td>
                <td>${pedido.profiles?.email || 'Cliente'}</td>
                <td>S/ ${parseFloat(pedido.total).toFixed(2)}</td>
                <td><span class="badge bg-estado-${pedido.estado}">${pedido.estado}</span></td>
                <td>${new Date(pedido.created_at).toLocaleDateString('es-PE')}</td>
                <td>
                    <button class="btn btn-sm btn-outline-primary" onclick="mostrarModalEstado('${pedido.id}')">
                        <i class="bi bi-pencil"></i>
                    </button>
                </td>
            `;
            tbody.appendChild(fila);
        });
        
    } catch (error) {
        console.error('Error cargando todos los pedidos:', error);
    }
}

async function cargarTodosUsuarios() {
    try {
        const { data: usuarios } = await supabase
            .from('profiles')
            .select('*')
            .eq('role', 'cliente')
            .order('created_at', { ascending: false });
        
        const tbody = document.getElementById('usuariosBody');
        tbody.innerHTML = '';
        
        for (const usuario of usuarios || []) {
            const { data: pedidos } = await supabase
                .from('pedidos')
                .select('total')
                .eq('user_id', usuario.id)
                .neq('estado', 'cancelado');
            
            const totalPedidos = pedidos?.length || 0;
            const totalGastado = pedidos?.reduce((sum, p) => sum + parseFloat(p.total || 0), 0) || 0;
            
            const fila = document.createElement('tr');
            fila.innerHTML = `
                <td>${usuario.email}</td>
                <td>${usuario.nombre_completo || '-'}</td>
                <td>${usuario.telefono || '-'}</td>
                <td>${new Date(usuario.created_at).toLocaleDateString('es-PE')}</td>
                <td>${totalPedidos}</td>
                <td>S/ ${totalGastado.toFixed(2)}</td>
            `;
            tbody.appendChild(fila);
        }
        
    } catch (error) {
        console.error('Error cargando usuarios:', error);
    }
}

async function cargarTodosEmpleados() {
    try {
        const { data: empleados } = await supabase
            .from('profiles')
            .select('*')
            .in('role', ['empleado', 'admin'])
            .order('role', { ascending: false });
        
        const tbody = document.getElementById('empleadosBody');
        tbody.innerHTML = '';
        
        empleados?.forEach(emp => {
            const fila = document.createElement('tr');
            fila.innerHTML = `
                <td>${emp.email}</td>
                <td>${emp.nombre_completo || '-'}</td>
                <td><span class="badge ${emp.role === 'admin' ? 'bg-danger' : 'bg-info'}">${emp.role}</span></td>
                <td>${emp.telefono || '-'}</td>
                <td>${new Date(emp.created_at).toLocaleDateString('es-PE')}</td>
                <td>
                    <button class="btn btn-sm btn-warning">
                        <i class="bi bi-pencil"></i>
                    </button>
                </td>
            `;
            tbody.appendChild(fila);
        });
        
    } catch (error) {
        console.error('Error cargando empleados:', error);
    }
}

async function cargarTodosProductos() {
    try {
        const { data: productos } = await supabase
            .from('productos')
            .select('*')
            .order('categoria', { ascending: true });
        
        const tbody = document.getElementById('productosBody');
        tbody.innerHTML = '';
        
        productos?.forEach(prod => {
            const fila = document.createElement('tr');
            fila.innerHTML = `
                <td>${prod.id}</td>
                <td>${prod.nombre}</td>
                <td>${prod.categoria}</td>
                <td>S/ ${parseFloat(prod.precio).toFixed(2)}</td>
                <td>${prod.stock}</td>
                <td>
                    <button class="btn btn-sm btn-warning">
                        <i class="bi bi-pencil"></i>
                    </button>
                </td>
            `;
            tbody.appendChild(fila);
        });
        
    } catch (error) {
        console.error('Error cargando productos:', error);
    }
}

// ===== MODAL CAMBIAR ESTADO =====
window.mostrarModalEstado = function(pedidoId) {
    document.getElementById('pedidoId').value = pedidoId;
    const modal = new bootstrap.Modal(document.getElementById('estadoModal'));
    modal.show();
};

window.actualizarEstado = async function() {
    const pedidoId = document.getElementById('pedidoId').value;
    const nuevoEstado = document.getElementById('nuevoEstado').value;
    
    try {
        const { error } = await supabase
            .from('pedidos')
            .update({ estado: nuevoEstado })
            .eq('id', pedidoId);
        
        if (error) throw error;
        
        alert('✅ Estado actualizado correctamente');
        
        // Cerrar modal
        const modal = bootstrap.Modal.getInstance(document.getElementById('estadoModal'));
        modal.hide();
        
        // Recargar datos
        await cargarTodosPedidos();
        await cargarUltimosPedidos();
        await crearGraficos();
        
    } catch (error) {
        console.error('Error actualizando estado:', error);
        alert('❌ Error al actualizar estado');
    }
};

// ===== FUNCIONES AUXILIARES =====
function mostrarFecha() {
    const ahora = new Date();
    const opciones = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    document.getElementById('currentDate').textContent = ahora.toLocaleDateString('es-ES', opciones);
}