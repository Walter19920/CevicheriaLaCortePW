// empleado.js - Dashboard para atención de pedidos

// ===== CONFIGURACIÓN SUPABASE =====
const SUPABASE_URL = 'https://tkkdcftpqakuivdpmucq.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRra2RjZnRwcWFrdWl2ZHBtdWNxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQwNzY1OTQsImV4cCI6MjA3OTY1MjU5NH0.71pqCOMBPFCwvvqT8rtBE9sdIMOgtmYL6tzwb-HOEHg';

const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ===== CLASE PRINCIPAL =====
class DashboardEmpleado {
    constructor() {
        this.pedidos = [];
        this.usuario = null;
        this.filtroEstado = 'todos';
        this.filtroFecha = '';
        this.busqueda = '';
        this.orden = 'recientes';
        this.subscription = null;
        
        this.init();
    }

    async init() {
        console.log('👨‍🍳 Dashboard Empleado inicializando...');
        
        // Verificar autenticación y rol
        await this.verificarAutenticacion();
        
        // Cargar datos
        await this.cargarPedidos();
        
        // Configurar eventos
        this.configurarEventos();
        
        // Suscribirse a cambios en tiempo real
        this.suscribirCambios();
        
        // Actualizar UI
        this.actualizarContadores();
        this.actualizarEstadisticas();
        this.mostrarMensaje('✅ Sistema listo', 'success');
    }

    // ===== AUTENTICACIÓN =====
    async verificarAutenticacion() {
        const { data: { session } } = await supabase.auth.getSession();
        
        if (!session) {
            window.location.href = 'login.html';
            return;
        }
        
        this.usuario = session.user;
        
        // Verificar que sea empleado o admin
        const { data: profile } = await supabase
            .from('profiles')
            .select('role')
            .eq('id', this.usuario.id)
            .single();
        
        if (!['empleado', 'admin'].includes(profile?.role)) {
            this.mostrarMensaje('⛔ No tienes permiso para acceder a esta página', 'danger');
            setTimeout(() => window.location.href = 'compras.html', 2000);
            return;
        }
        
        // Mostrar email en navbar
        document.getElementById('user-email').textContent = this.usuario.email;
    }

    // ===== CARGAR DATOS (OPTIMIZADO) =====
    async cargarPedidos() {
        try {
            console.log('🔄 Cargando pedidos...');
            console.log('Filtro fecha actual:', this.filtroFecha);
            
            // 1. PRUEBA SIMPLE PRIMERO - Sin relaciones ni filtros
            const { data: testPedidos, error: testError } = await supabase
                .from('pedidos')
                .select('*')
                .limit(5);
            
            console.log('📊 TEST - Pedidos básicos:', testPedidos);
            console.log('❌ TEST - Error:', testError);
            
            // 2. Construir query base CON MANEJO DE ERRORES
            let query = supabase
                .from('pedidos')
                .select('*');
            
            // 3. Filtrar por fecha si existe
           if (this.filtroFecha) {
    // Crear fechas en zona horaria local de Perú
    const [year, month, day] = this.filtroFecha.split('-');
    
    const fechaInicio = new Date(year, month - 1, day, 0, 0, 0, 0);
    const fechaFin = new Date(year, month - 1, day, 23, 59, 59, 999);
    
    query = query
        .gte('created_at', fechaInicio.toISOString())
        .lte('created_at', fechaFin.toISOString());
    
    console.log('🗓️ Filtrando:', {
        fecha: this.filtroFecha,
        desde: fechaInicio.toISOString(),
        hasta: fechaFin.toISOString()
    });
}
            
            // 4. Ejecutar query
            const { data: pedidos, error } = await query.order('created_at', { ascending: false });
            
            console.log('📦 Pedidos cargados:', pedidos);
            console.log('❌ Error:', error);
            
            if (error) {
                console.error('Error completo:', error);
                throw error;
            }
            
            if (!pedidos || pedidos.length === 0) {
                console.log('⚠️ No hay pedidos para mostrar');
                this.pedidos = [];
                this.renderizarPedidos();
                this.actualizarContadores();
                this.actualizarEstadisticas();
                return;
            }
            
            console.log(`✅ ${pedidos.length} pedidos encontrados`);
            
            // 5. Intentar cargar profiles (si falla, continuar sin ellos)
            try {
                const { data: profiles } = await supabase
                    .from('profiles')
                    .select('id, email, nombre_completo, telefono')
                    .in('id', pedidos.map(p => p.user_id));
                
                console.log('👤 Profiles cargados:', profiles?.length || 0);
                
                // Mapear profiles a pedidos
                const profilesMap = {};
                (profiles || []).forEach(profile => {
                    profilesMap[profile.id] = profile;
                });
                
                pedidos = pedidos.map(pedido => ({
                    ...pedido,
                    profiles: profilesMap[pedido.user_id] || null
                }));
            } catch (profileError) {
                console.warn('⚠️ No se pudieron cargar profiles:', profileError);
                // Continuar sin profiles
            }
            
            // 6. Obtener TODOS los IDs de pedidos
            const pedidoIds = pedidos.map(p => p.id);
            
            // 7. Cargar TODOS los items de una sola vez
            const { data: todosItems } = await supabase
                .from('pedido_items')
                .select('*')
                .in('pedido_id', pedidoIds);
            
            console.log('🛒 Items cargados:', todosItems?.length || 0);
            
            // 8. Agrupar items por pedido
            const itemsPorPedido = {};
            (todosItems || []).forEach(item => {
                if (!itemsPorPedido[item.pedido_id]) {
                    itemsPorPedido[item.pedido_id] = [];
                }
                itemsPorPedido[item.pedido_id].push(item);
            });
            
            // 9. Asignar items a cada pedido
            this.pedidos = pedidos.map(pedido => ({
                ...pedido,
                pedido_items: itemsPorPedido[pedido.id] || []
            }));
            
            // 10. Actualizar UI
            console.log('🎨 Renderizando', this.pedidos.length, 'pedidos');
            this.renderizarPedidos();
            this.actualizarContadores();
            this.actualizarEstadisticas();
            
            console.log('✅ Pedidos cargados completamente');
            
        } catch (error) {
            console.error('💥 Error completo:', error);
            console.error('Stack:', error.stack);
            this.mostrarMensaje('❌ Error: ' + error.message, 'danger');
            
            // Mostrar pedidos vacíos para no dejar la pantalla bloqueada
            this.pedidos = [];
            this.renderizarPedidos();
        }
    }

    // ===== RENDERIZAR PEDIDOS =====
    renderizarPedidos() {
        const container = document.getElementById('pedidos-container');
        if (!container) return;
        
        // Filtrar pedidos según estado y búsqueda
        let pedidosFiltrados = this.pedidos;
        
        // Filtrar por estado
        if (this.filtroEstado !== 'todos') {
            pedidosFiltrados = pedidosFiltrados.filter(p => p.estado === this.filtroEstado);
        }
        
        // Filtrar por búsqueda
        if (this.busqueda) {
            const busquedaLower = this.busqueda.toLowerCase();
            pedidosFiltrados = pedidosFiltrados.filter(p => 
                p.id.toLowerCase().includes(busquedaLower) ||
                p.profiles?.email?.toLowerCase().includes(busquedaLower) ||
                p.profiles?.nombre_completo?.toLowerCase().includes(busquedaLower)
            );
        }
        
        // Ordenar
        pedidosFiltrados = this.aplicarOrden(pedidosFiltrados);
        
        // Si no hay pedidos
        if (pedidosFiltrados.length === 0) {
            container.innerHTML = `
                <div class="col-12 text-center my-5">
                    <i class="fas fa-inbox fa-3x text-muted mb-3"></i>
                    <h4 class="text-muted">No hay pedidos</h4>
                    <p class="text-muted">${this.filtroEstado !== 'todos' ? `No hay pedidos ${this.formatearEstado(this.filtroEstado)}` : 'No se encontraron pedidos'}</p>
                </div>
            `;
            return;
        }
        
        // Renderizar cards de pedidos
        container.innerHTML = pedidosFiltrados.map(pedido => this.crearCardPedido(pedido)).join('');
        
        // Agregar eventos a los botones
        this.agregarEventosBotones();
    }

    crearCardPedido(pedido) {
        const fecha = new Date(pedido.created_at).toLocaleString('es-PE');
        const clienteNombre = pedido.profiles?.nombre_completo || pedido.profiles?.email || 'Cliente';
        
        // 1. OBTENER información del siguiente estado
        const estadoInfo = this.obtenerSiguienteEstado(pedido.estado);
        const siguienteEstado = estadoInfo.siguiente;
        const puedeCancelar = estadoInfo.cancelar;
        
        // 2. GENERAR botones dinámicamente
        let botonesHTML = `
            <button class="btn btn-accion btn-primary btn-sm btn-ver-detalles" data-id="${pedido.id}">
                <i class="fas fa-eye"></i> Ver
            </button>
        `;
        
        // 3. Botón para cambiar al siguiente estado (si existe)
        if (siguienteEstado) {
            const textoBoton = this.formatearAccion(siguienteEstado);
            const colorBoton = this.obtenerColorBoton(siguienteEstado);
            botonesHTML += `
                <button class="btn btn-accion btn-${colorBoton} btn-sm btn-siguiente" data-id="${pedido.id}" data-estado="${siguienteEstado}">
                    <i class="fas fa-arrow-right"></i> ${textoBoton}
                </button>
            `;
        }
        
        // 4. Botón para cancelar (si está permitido)
        if (puedeCancelar) {
            botonesHTML += `
                <button class="btn btn-accion btn-danger btn-sm btn-cancelar" data-id="${pedido.id}">
                    <i class="fas fa-times"></i> Cancelar
                </button>
            `;
        }
        
        // 5. RETORNAR el HTML completo
        return `
            <div class="col-md-6 col-lg-4 mb-3">
                <div class="card card-pedido estado-${pedido.estado} h-100">
                    <div class="card-header d-flex justify-content-between align-items-center">
                        <span><strong>Pedido #${pedido.id.slice(0, 8)}</strong></span>
                        <span class="badge badge-estado badge-${pedido.estado}">
                            ${this.formatearEstado(pedido.estado)}
                        </span>
                    </div>
                    
                    <div class="card-body">
                        <div class="info-pedido mb-3">
                            <p class="mb-2">
                                <i class="fas fa-user me-1 text-primary"></i>
                                <strong>Cliente:</strong> ${clienteNombre}
                            </p>
                            <p class="mb-2">
                                <i class="fas fa-clock me-1 text-primary"></i>
                                <strong>Fecha:</strong> ${fecha}
                            </p>
                            <p class="mb-2">
                                <i class="fas fa-shopping-cart me-1 text-primary"></i>
                                <strong>Productos:</strong> ${pedido.pedido_items?.length || 0}
                            </p>
                            <p class="mb-2">
                                <i class="fas fa-money-bill-wave me-1 text-primary"></i>
                                <strong>Total:</strong> <span class="text-success fw-bold">S/ ${pedido.total?.toFixed(2) || '0.00'}</span>
                            </p>
                            ${pedido.descuento > 0 ? `
                                <p class="mb-0">
                                    <i class="fas fa-tag me-1 text-warning"></i>
                                    <strong>Descuento:</strong> <span class="text-danger">S/ ${pedido.descuento.toFixed(2)}</span>
                                </p>
                            ` : ''}
                        </div>
                        
                        <div class="d-flex flex-wrap gap-2">
                            ${botonesHTML}
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    // ===== MANEJO DE ESTADOS =====
    obtenerSiguienteEstado(estadoActual) {
        const flujo = {
            'pendiente': { siguiente: 'en_preparacion', cancelar: true },
            'en_preparacion': { siguiente: 'listo', cancelar: true },
            'listo': { siguiente: 'entregado', cancelar: false },
            'entregado': { siguiente: null, cancelar: false },
            'cancelado': { siguiente: null, cancelar: false }
        };
        
        return flujo[estadoActual] || { siguiente: null, cancelar: false };
    }

    formatearEstado(estado) {
        const estados = {
            'pendiente': 'Pendiente',
            'en_preparacion': 'En preparación',
            'listo': 'Listo',
            'entregado': 'Entregado',
            'cancelado': 'Cancelado'
        };
        return estados[estado] || estado;
    }

    formatearAccion(estado) {
        const acciones = {
            'en_preparacion': 'Preparar',
            'listo': 'Marcar Listo',
            'entregado': 'Entregar'
        };
        return acciones[estado] || estado;
    }

    obtenerColorBoton(estado) {
        const colores = {
            'en_preparacion': 'info',
            'listo': 'success',
            'entregado': 'secondary'
        };
        return colores[estado] || 'primary';
    }

    // ===== ACTUALIZAR ESTADO =====
    async actualizarEstadoPedido(pedidoId, nuevoEstado) {
        if (!pedidoId || !nuevoEstado) return;
        
        try {
            const { error } = await supabase
                .from('pedidos')
                .update({ estado: nuevoEstado }) 
                .eq('id', pedidoId);
            
            if (error) throw error;
            
            this.mostrarMensaje(`✅ Pedido actualizado a: ${this.formatearEstado(nuevoEstado)}`, 'success');
            
            // Recargar pedidos
            await this.cargarPedidos();
            
        } catch (error) {
            console.error('Error actualizando pedido:', error);
            this.mostrarMensaje('❌ Error al actualizar el pedido', 'danger');
        }
    }

    async cancelarPedido(pedidoId) {
        if (!confirm('¿Estás seguro de cancelar este pedido?')) return;
        
        await this.actualizarEstadoPedido(pedidoId, 'cancelado');
    }

    // ===== DETALLES DEL PEDIDO =====
    // ===== DETALLES DEL PEDIDO =====
async mostrarDetalles(pedidoId) {
    const pedido = this.pedidos.find(p => p.id === pedidoId);
    if (!pedido) return;
    
    const detallesBody = document.getElementById('detalles-body');
    const items = pedido.pedido_items || [];
    
    // CARGAR EMAIL DESDE PROFILES SI NO ESTÁ
    let cliente = pedido.profiles;
    
    if (!cliente || !cliente.email) {
        // Cargar desde profiles usando el user_id
        const { data: profileData } = await supabase
            .from('profiles')
            .select('email, nombre_completo, telefono')
            .eq('id', pedido.user_id)
            .single();
        
        if (profileData) {
            cliente = profileData;
        }
    }
    
    detallesBody.innerHTML = `
        <div class="row">
            <div class="col-md-6">
                <h6 class="text-primary"><i class="fas fa-user me-2"></i>Información del Cliente</h6>
                <div class="detalle-item">
                    <span>Nombre:</span>
                    <strong>${cliente?.nombre_completo || 'No especificado'}</strong>
                </div>
                <div class="detalle-item">
                    <span>Email:</span>
                    <strong>${cliente?.email || 'No disponible'}</strong>
                </div>
                <div class="detalle-item">
                    <span>Teléfono:</span>
                    <strong>${cliente?.telefono || 'No especificado'}</strong>
                </div>
            </div>
            
            <div class="col-md-6">
                <h6 class="text-primary"><i class="fas fa-receipt me-2"></i>Información del Pedido</h6>
                <div class="detalle-item">
                    <span>ID Pedido:</span>
                    <code>${pedido.id}</code>
                </div>
                <div class="detalle-item">
                    <span>Fecha:</span>
                    <strong>${new Date(pedido.created_at).toLocaleString('es-PE')}</strong>
                </div>
                <div class="detalle-item">
                    <span>Estado:</span>
                    <span class="badge badge-estado badge-${pedido.estado}">
                        ${this.formatearEstado(pedido.estado)}
                    </span>
                </div>
                <div class="detalle-item">
                    <span>Cupón usado:</span>
                    <strong>${pedido.cupon_usado || 'Ninguno'}</strong>
                </div>
            </div>
        </div>
        
        <hr>
        
        <h6 class="text-primary"><i class="fas fa-shopping-basket me-2"></i>Productos (${items.length})</h6>
        <div class="lista-productos">
            ${items.length > 0 ? items.map(item => `
                <div class="producto-item">
                    <div>
                        <strong>${item.producto_nombre}</strong><br>
                        <small class="text-muted">Código: ${item.producto_id.slice(0, 8)}</small>
                    </div>
                    <div class="text-end">
                        <div>S/ ${item.precio_unitario.toFixed(2)} x ${item.cantidad}</div>
                        <strong>S/ ${item.subtotal.toFixed(2)}</strong>
                    </div>
                </div>
            `).join('') : '<p class="text-muted">No hay productos</p>'}
        </div>
        
        <hr>
        
        <div class="row">
            <div class="col-md-6">
                <div class="detalle-item">
                    <span>Subtotal:</span>
                    <strong>S/ ${(pedido.total + pedido.descuento).toFixed(2)}</strong>
                </div>
                ${pedido.descuento > 0 ? `
                    <div class="detalle-item">
                        <span>Descuento:</span>
                        <strong class="text-danger">- S/ ${pedido.descuento.toFixed(2)}</strong>
                    </div>
                ` : ''}
            </div>
            <div class="col-md-6">
                <div class="detalle-item">
                    <span class="h5">Total a pagar:</span>
                    <strong class="h4 text-success">S/ ${pedido.total.toFixed(2)}</strong>
                </div>
            </div>
        </div>
    `;
    
    // Mostrar modal
    const modal = new bootstrap.Modal(document.getElementById('modalDetalles'));
    modal.show();
}

    // ===== SUSCRIPCIÓN A CAMBIOS EN TIEMPO REAL =====
    suscribirCambios() {
        console.log('🔔 Suscribiendo a cambios en tiempo real...');
        
        this.subscription = supabase
            .channel('pedidos-realtime')
            .on('postgres_changes', 
                { 
                    event: '*', 
                    schema: 'public', 
                    table: 'pedidos' 
                }, 
                (payload) => {
                    console.log('🔔 Cambio detectado:', payload.eventType);
                    
                    // Recargar pedidos
                    this.cargarPedidos();
                    
                    // Mostrar mensaje según el evento
                    if (payload.eventType === 'INSERT') {
                        this.mostrarMensaje('🆕 Nuevo pedido recibido', 'info');
                    } else if (payload.eventType === 'UPDATE') {
                        this.mostrarMensaje('🔄 Pedido actualizado', 'info');
                    }
                }
            )
            .subscribe((status) => {
                if (status === 'SUBSCRIBED') {
                    console.log('✅ Suscripción activa');
                }
            });
    }

    // ===== UTILIDADES =====
    aplicarOrden(pedidos) {
        switch(this.orden) {
            case 'antiguos':
                return [...pedidos].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
            case 'total-mayor':
                return [...pedidos].sort((a, b) => b.total - a.total);
            case 'total-menor':
                return [...pedidos].sort((a, b) => a.total - b.total);
            case 'recientes':
            default:
                return [...pedidos].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        }
    }

    actualizarContadores() {
        const contadores = {
            'pendientes': 'pendiente',
            'preparacion': 'en_preparacion',
            'listo': 'listo',
            'entregados': 'entregado',
            'cancelados': 'cancelado'
        };
        
        Object.entries(contadores).forEach(([id, estado]) => {
            const contador = this.pedidos.filter(p => p.estado === estado).length;
            const elemento = document.getElementById(`contador-${id}`);
            if (elemento) elemento.textContent = contador;
        });
    }

    actualizarEstadisticas() {
    if (!this.pedidos || this.pedidos.length === 0) {
        document.getElementById('stats-hoy-pedidos').textContent = '0';
        document.getElementById('stats-hoy-ingresos').textContent = 'S/ 0.00';
        return;
    }
    
    const hoy = new Date();
    const añoHoy = hoy.getFullYear();
    const mesHoy = hoy.getMonth();
    const diaHoy = hoy.getDate();
    
    // SOLO pedidos activos de hoy (pendientes, en_preparacion, listo)
    const pedidosHoy = this.pedidos.filter(p => {
        const fechaPedido = new Date(p.created_at);
        const esHoy = fechaPedido.getFullYear() === añoHoy &&
                      fechaPedido.getMonth() === mesHoy &&
                      fechaPedido.getDate() === diaHoy;
        
        const esActivo = ['pendiente', 'en_preparacion', 'listo'].includes(p.estado);
        
        return esHoy && esActivo;
    });
    
    const totalHoy = pedidosHoy.reduce((sum, p) => sum + (p.total || 0), 0);
    
    document.getElementById('stats-hoy-pedidos').textContent = pedidosHoy.length;
    document.getElementById('stats-hoy-ingresos').textContent = `S/ ${totalHoy.toFixed(2)}`;
}

    mostrarMensaje(texto, tipo = 'info') {
        const mensajeDiv = document.getElementById('mensaje-empleado');
        const mensajeTexto = document.getElementById('mensaje-texto');
        
        if (!mensajeDiv || !mensajeTexto) return;
        
        mensajeDiv.className = `alert alert-${tipo}`;
        mensajeTexto.textContent = texto;
        mensajeDiv.classList.remove('d-none');
        
        // Auto-ocultar mensajes de éxito/info
        if (tipo === 'success' || tipo === 'info') {
            setTimeout(() => {
                mensajeDiv.classList.add('d-none');
            }, 3000);
        }
    }

    // ===== CONFIGURACIÓN DE EVENTOS =====
    configurarEventos() {
        // Botones de filtro
        document.getElementById('btn-todos')?.addEventListener('click', () => {
            this.filtroEstado = 'todos';
            this.actualizarBotonesActivos('btn-todos');
            this.renderizarPedidos();
        });
        
        document.getElementById('btn-pendientes')?.addEventListener('click', () => {
            this.filtroEstado = 'pendiente';
            this.actualizarBotonesActivos('btn-pendientes');
            this.renderizarPedidos();
        });
        
        document.getElementById('btn-preparacion')?.addEventListener('click', () => {
            this.filtroEstado = 'en_preparacion';
            this.actualizarBotonesActivos('btn-preparacion');
            this.renderizarPedidos();
        });
        
        document.getElementById('btn-listo')?.addEventListener('click', () => {
            this.filtroEstado = 'listo';
            this.actualizarBotonesActivos('btn-listo');
            this.renderizarPedidos();
        });
        
        document.getElementById('btn-entregados')?.addEventListener('click', () => {
            this.filtroEstado = 'entregado';
            this.actualizarBotonesActivos('btn-entregados');
            this.renderizarPedidos();
        });
        
        document.getElementById('btn-cancelados')?.addEventListener('click', () => {
            this.filtroEstado = 'cancelado';
            this.actualizarBotonesActivos('btn-cancelados');
            this.renderizarPedidos();
        });
        
        // Botón actualizar
        document.getElementById('btn-refresh')?.addEventListener('click', () => {
            this.mostrarMensaje('🔄 Actualizando pedidos...', 'info');
            this.cargarPedidos();
        });
        
        // Filtro por fecha
        document.getElementById('filtro-fecha')?.addEventListener('change', (e) => {
            this.filtroFecha = e.target.value;
            this.cargarPedidos();
        });
        
        document.getElementById('btn-hoy')?.addEventListener('click', () => {
            const hoy = new Date().toISOString().split('T')[0];
            const inputFecha = document.getElementById('filtro-fecha');
            if (inputFecha) {
                inputFecha.value = hoy;
                this.filtroFecha = hoy;
                this.cargarPedidos();
            }
        });
        
        // Búsqueda
        document.getElementById('buscar-pedido')?.addEventListener('input', (e) => {
            this.busqueda = e.target.value;
            this.renderizarPedidos();
        });
        
        // Ordenar
        document.querySelectorAll('[data-sort]').forEach(item => {
            item.addEventListener('click', (e) => {
                e.preventDefault();
                this.orden = e.target.getAttribute('data-sort');
                this.renderizarPedidos();
            });
        });
    }

    actualizarBotonesActivos(botonActivoId) {
        // Remover clase active de todos
        document.querySelectorAll('.list-group-item').forEach(item => {
            item.classList.remove('active');
        });
        
        // Agregar active al botón clickeado
        const botonActivo = document.getElementById(botonActivoId);
        if (botonActivo) botonActivo.classList.add('active');
    }

    agregarEventosBotones() {
        // Botones ver detalles
        document.querySelectorAll('.btn-ver-detalles').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const pedidoId = e.currentTarget.getAttribute('data-id');
                this.mostrarDetalles(pedidoId);
            });
        });
        
        // Botones siguiente estado
        document.querySelectorAll('.btn-siguiente').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const pedidoId = e.currentTarget.getAttribute('data-id');
                const nuevoEstado = e.currentTarget.getAttribute('data-estado');
                this.actualizarEstadoPedido(pedidoId, nuevoEstado);
            });
        });
        
        // Botones cancelar
        document.querySelectorAll('.btn-cancelar').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const pedidoId = e.currentTarget.getAttribute('data-id');
                this.cancelarPedido(pedidoId);
            });
        });
    }

    // ===== LIMPIEZA =====
    destruir() {
        if (this.subscription) {
            supabase.removeChannel(this.subscription);
        }
    }
}

// ===== INICIALIZACIÓN =====
document.addEventListener('DOMContentLoaded', () => {
    window.dashboardEmpleado = new DashboardEmpleado();
});

// Limpieza al salir
window.addEventListener('beforeunload', () => {
    if (window.dashboardEmpleado) {
        window.dashboardEmpleado.destruir();
    }
});

// ===== FUNCIÓN GLOBAL PARA CERRAR SESIÓN =====
window.cerrarSesion = async function() {
    if (!confirm('¿Estás seguro de cerrar sesión?')) return;
    
    const { error } = await supabase.auth.signOut();
    if (!error) {
        window.location.href = 'login.html';
    } else {
        console.error('Error al cerrar sesión:', error);
        alert('Error al cerrar sesión');
    }
};