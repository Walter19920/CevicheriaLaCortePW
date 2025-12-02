// ===== CONFIGURACIÓN SUPABASE =====
const SUPABASE_URL = 'https://tkkdcftpqakuivdpmucq.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRra2RjZnRwcWFrdWl2ZHBtdWNxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQwNzY1OTQsImV4cCI6MjA3OTY1MjU5NH0.71pqCOMBPFCwvvqT8rtBE9sdIMOgtmYL6tzwb-HOEHg';

const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ===== CLASE DASHBOARD ADMIN =====
class DashboardAdmin {
    constructor() {
        this.pedidos = [];
        this.productos = [];
        this.usuarios = [];
        this.chartVentas = null;
        this.chartEstados = null;
        this.init();
    }

    async init() {
        console.log('👑 Iniciando Dashboard Admin...');
        
        await this.verificarAcceso();
        this.configurarEventos();
        await this.cargarDatos();
        this.inicializarGraficos();
    }

    // ===== VERIFICAR ACCESO =====
    async verificarAcceso() {
        const { data: { session } } = await supabase.auth.getSession();
        
        if (!session) {
            alert('⚠️ Debes iniciar sesión');
            window.location.href = 'compras.html';
            return;
        }

        const { data: profile } = await supabase
            .from('profiles')
            .select('role, nombre_completo, email')
            .eq('id', session.user.id)
            .single();

        if (!profile || profile.role !== 'admin') {
            alert('⛔ Acceso denegado. Solo administradores.');
            window.location.href = 'compras.html';
            return;
        }

        document.getElementById('admin-nombre').innerHTML = 
            `<i class="fas fa-user-shield"></i> ${profile.nombre_completo || profile.email}`;

        console.log('✅ Acceso admin verificado');
    }

    // ===== CONFIGURAR EVENTOS =====
    configurarEventos() {
        document.getElementById('btn-logout').onclick = async () => {
            await supabase.auth.signOut();
            window.location.href = 'compras.html';
        };

        // Form nuevo producto
        document.getElementById('formNuevoProducto').onsubmit = (e) => {
            e.preventDefault();
            this.crearProducto();
        };
    }

    // ===== CARGAR DATOS =====
    async cargarDatos() {
        try {
            // Cargar pedidos
            const { data: pedidos } = await supabase
                .from('pedidos')
                .select(`*, pedido_items(*), profiles:user_id(email)`)
                .order('created_at', { ascending: false });
            
            this.pedidos = pedidos || [];

            // Cargar productos
            const { data: productos } = await supabase
                .from('productos')
                .select('*')
                .order('nombre');
            
            this.productos = productos || [];

            // Cargar usuarios
            const { data: usuarios } = await supabase
                .from('profiles')
                .select('*');
            
            this.usuarios = usuarios || [];

            console.log(`✅ Datos cargados: ${this.pedidos.length} pedidos, ${this.productos.length} productos`);

            this.actualizarEstadisticas();
            this.actualizarGraficos();
            this.mostrarProductosTop();
            this.mostrarUltimosPedidos();
            this.mostrarTablaProductos();

        } catch (err) {
            console.error('❌ Error cargando datos:', err);
        }
    }

    // ===== ACTUALIZAR ESTADÍSTICAS =====
    actualizarEstadisticas() {
        // Total ventas
        const totalVentas = this.pedidos.reduce((sum, p) => sum + p.total, 0);
        document.getElementById('stat-total-ventas').textContent = `S/ ${totalVentas.toFixed(2)}`;

        // Total pedidos
        document.getElementById('stat-total-pedidos').textContent = this.pedidos.length;

        // Pedidos hoy
        const hoy = new Date().toDateString();
        const pedidosHoy = this.pedidos.filter(p => 
            new Date(p.created_at).toDateString() === hoy
        ).length;
        document.getElementById('stat-pedidos-hoy').textContent = pedidosHoy;

        // Clientes totales
        document.getElementById('stat-clientes').textContent = this.usuarios.length;
    }

    // ===== INICIALIZAR GRÁFICOS =====
    inicializarGraficos() {
        // Gráfico de ventas
        const ctxVentas = document.getElementById('chartVentas').getContext('2d');
        this.chartVentas = new Chart(ctxVentas, {
            type: 'line',
            data: {
                labels: [],
                datasets: [{
                    label: 'Ventas (S/)',
                    data: [],
                    borderColor: 'rgb(75, 192, 192)',
                    backgroundColor: 'rgba(75, 192, 192, 0.2)',
                    tension: 0.4,
                    fill: true
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                plugins: {
                    legend: { display: true }
                }
            }
        });

        // Gráfico de estados
        const ctxEstados = document.getElementById('chartEstados').getContext('2d');
        this.chartEstados = new Chart(ctxEstados, {
            type: 'doughnut',
            data: {
                labels: ['Pendiente', 'En Preparación', 'Listo', 'Entregado'],
                datasets: [{
                    data: [0, 0, 0, 0],
                    backgroundColor: ['#ffc107', '#17a2b8', '#28a745', '#6c757d']
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true
            }
        });
    }

    // ===== ACTUALIZAR GRÁFICOS =====
    actualizarGraficos() {
        // Ventas por día (últimos 7 días)
        const ventasPorDia = {};
        const hoy = new Date();
        
        for (let i = 6; i >= 0; i--) {
            const fecha = new Date(hoy);
            fecha.setDate(fecha.getDate() - i);
            const key = fecha.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit' });
            ventasPorDia[key] = 0;
        }

        this.pedidos.forEach(p => {
            const fecha = new Date(p.created_at);
            const key = fecha.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit' });
            if (ventasPorDia[key] !== undefined) {
                ventasPorDia[key] += p.total;
            }
        });

        this.chartVentas.data.labels = Object.keys(ventasPorDia);
        this.chartVentas.data.datasets[0].data = Object.values(ventasPorDia);
        this.chartVentas.update();

        // Estados
        const estados = {
            pendiente: 0,
            en_preparacion: 0,
            listo: 0,
            entregado: 0
        };

        this.pedidos.forEach(p => {
            if (estados[p.estado] !== undefined) {
                estados[p.estado]++;
            }
        });

        this.chartEstados.data.datasets[0].data = Object.values(estados);
        this.chartEstados.update();
    }

    // ===== PRODUCTOS MÁS VENDIDOS =====
    mostrarProductosTop() {
        document.getElementById('loading-productos').style.display = 'none';
        
        const ventas = {};
        
        this.pedidos.forEach(pedido => {
            pedido.pedido_items.forEach(item => {
                if (!ventas[item.producto_nombre]) {
                    ventas[item.producto_nombre] = 0;
                }
                ventas[item.producto_nombre] += item.cantidad;
            });
        });

        const top5 = Object.entries(ventas)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5);

        const lista = document.getElementById('lista-productos-top');
        lista.innerHTML = top5.map((item, index) => `
            <li class="list-group-item d-flex justify-content-between align-items-center">
                <div>
                    <span class="badge bg-warning rounded-pill me-2">#${index + 1}</span>
                    <strong>${item[0]}</strong>
                </div>
                <span class="badge bg-primary rounded-pill">${item[1]} vendidos</span>
            </li>
        `).join('');
    }

    // ===== ÚLTIMOS PEDIDOS =====
    mostrarUltimosPedidos() {
        document.getElementById('loading-ultimos').style.display = 'none';
        
        const ultimos = this.pedidos.slice(0, 5);
        const tbody = document.querySelector('#tabla-ultimos-pedidos tbody');
        
        tbody.innerHTML = ultimos.map(p => `
            <tr>
                <td><small>#${p.id.slice(0, 8)}</small></td>
                <td><small>${p.profiles?.email || 'N/A'}</small></td>
                <td><strong>S/ ${p.total.toFixed(2)}</strong></td>
                <td>${this.getBadgeEstado(p.estado)}</td>
            </tr>
        `).join('');
    }

    getBadgeEstado(estado) {
        const badges = {
            pendiente: '<span class="badge bg-warning">Pendiente</span>',
            en_preparacion: '<span class="badge bg-info">En Prep.</span>',
            listo: '<span class="badge bg-success">Listo</span>',
            entregado: '<span class="badge bg-secondary">Entregado</span>'
        };
        return badges[estado] || '<span class="badge bg-dark">?</span>';
    }

    // ===== TABLA DE PRODUCTOS =====
    mostrarTablaProductos() {
        document.getElementById('loading-productos-tabla').style.display = 'none';
        
        const tbody = document.querySelector('#tabla-productos tbody');
        tbody.innerHTML = this.productos.map(p => `
            <tr>
                <td><code>${p.id}</code></td>
                <td><strong>${p.nombre}</strong></td>
                <td><span class="badge bg-secondary">${p.categoria}</span></td>
                <td>S/ ${p.precio.toFixed(2)}</td>
                <td>${p.stock || 100}</td>
                <td>
                    <button class="btn btn-sm btn-warning" onclick="dashboardAdmin.editarProducto('${p.id}')">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="btn btn-sm btn-danger" onclick="dashboardAdmin.eliminarProducto('${p.id}')">
                        <i class="fas fa-trash"></i>
                    </button>
                </td>
            </tr>
        `).join('');
    }

    // ===== CREAR PRODUCTO =====
    async crearProducto() {
        const producto = {
            id: document.getElementById('nuevo-id').value.trim(),
            nombre: document.getElementById('nuevo-nombre').value.trim(),
            categoria: document.getElementById('nuevo-categoria').value,
            precio: parseFloat(document.getElementById('nuevo-precio').value),
            stock: parseInt(document.getElementById('nuevo-stock').value),
            descripcion: document.getElementById('nuevo-descripcion').value.trim()
        };

        try {
            const { error } = await supabase
                .from('productos')
                .insert(producto);

            if (error) throw error;

            alert('✅ Producto creado exitosamente');
            bootstrap.Modal.getInstance(document.getElementById('modalNuevoProducto')).hide();
            document.getElementById('formNuevoProducto').reset();
            await this.cargarDatos();

        } catch (err) {
            alert('❌ Error: ' + err.message);
        }
    }

    // ===== EDITAR PRODUCTO =====
    async editarProducto(id) {
        const producto = this.productos.find(p => p.id === id);
        if (!producto) return;

        const nuevoNombre = prompt('Nuevo nombre:', producto.nombre);
        const nuevoPrecio = prompt('Nuevo precio:', producto.precio);
        const nuevoStock = prompt('Nuevo stock:', producto.stock);

        if (!nuevoNombre || !nuevoPrecio || !nuevoStock) return;

        try {
            const { error } = await supabase
                .from('productos')
                .update({
                    nombre: nuevoNombre,
                    precio: parseFloat(nuevoPrecio),
                    stock: parseInt(nuevoStock)
                })
                .eq('id', id);

            if (error) throw error;

            alert('✅ Producto actualizado');
            await this.cargarDatos();

        } catch (err) {
            alert('❌ Error: ' + err.message);
        }
    }

    // ===== ELIMINAR PRODUCTO =====
    async eliminarProducto(id) {
        if (!confirm('¿Seguro que deseas eliminar este producto?')) return;

        try {
            const { error } = await supabase
                .from('productos')
                .delete()
                .eq('id', id);

            if (error) throw error;

            alert('✅ Producto eliminado');
            await this.cargarDatos();

        } catch (err) {
            alert('❌ Error: ' + err.message);
        }
    }
}

// ===== INICIALIZAR =====
let dashboardAdmin;
document.addEventListener('DOMContentLoaded', () => {
    dashboardAdmin = new DashboardAdmin();
});