// ===== CONFIGURACIÓN SUPABASE =====
// ⚠️ REEMPLAZA CON TUS CREDENCIALES
const SUPABASE_URL = 'https://tkkdcftpqakuivdpmucq.supabase.co'; 
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRra2RjZnRwcWFrdWl2ZHBtdWNxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQwNzY1OTQsImV4cCI6MjA3OTY1MjU5NH0.71pqCOMBPFCwvvqT8rtBE9sdIMOgtmYL6tzwb-HOEHg';

const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

// ===== Carrito con Supabase =====
class CarritoCevicheria {
    constructor() {
        this.carrito = [];
        this.cuponAplicado = null;
        this.productos = []; // Productos desde Supabase
        this.usuario = null;
        this.cuponesValidos = {
            'DELICIA10': { descuento: 10, descripcion: '10% de descuento' },
            'CEVICHERIA15': { descuento: 15, descripcion: '15% de descuento' },
            'BIENVENIDO20': { descuento: 20, descripcion: '20% de descuento en tu primera compra' },
            'CEVICHE5': { descuento: 5, descripcion: '5% de descuento en ceviches' }
        };
        this.init();
    }

    async init() {
        console.log('🛒 Carrito Supabase - Inicializado');
        
        // Verificar sesión
        await this.verificarSesion();
        
        // Cargar productos desde Supabase
        await this.cargarProductosSupabase();
        
        this.cargarCarrito();
        this.initBotonesAgregar();
        this.initModalProducto();
        this.initCuponDescuento();
        this.initBotonesAccion();
        this.initFiltrosCategorias();
        this.initAuth();
        this.renderizarCarrito();
        this.actualizarUI();
        this.initHistorialPedidos();
    }

    // ===== AUTENTICACIÓN =====
    async verificarSesion() {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
            this.usuario = session.user;
            window.usuarioLogueado = true;
            this.mostrarUsuarioLogueado();
        }
    }

    initAuth() {
        const formLogin = document.getElementById('loginForm');
        if (!formLogin) return;

        // Cambiar comportamiento del login
        formLogin.onsubmit = async (e) => {
            e.preventDefault();
            
            const correo = document.getElementById('correo').value;
            const clave = document.getElementById('clave').value;
            const mensaje = document.getElementById('loginMessage');

            try {
                // Intentar login
                const { data, error } = await supabase.auth.signInWithPassword({
                    email: correo,
                    password: clave
                });

                if (error) {
                    // Si no existe, crear cuenta
                    const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
                        email: correo,
                        password: clave
                    });

                    if (signUpError) throw signUpError;

                    mensaje.textContent = "✅ Cuenta creada e iniciada sesión";
                    mensaje.classList.add('text-success');
                    this.usuario = signUpData.user;
                } else {
                    mensaje.textContent = "✅ Inicio de sesión correcto";
                    mensaje.classList.add('text-success');
                    this.usuario = data.user;
                }

                window.usuarioLogueado = true;
                this.mostrarUsuarioLogueado();

                setTimeout(() => {
                    const modal = bootstrap.Modal.getInstance(document.getElementById('modalLogin'));
                    modal.hide();
                    formLogin.reset();
                    mensaje.textContent = "";
                    
                    // Procesar pago automáticamente
                    this.procesarPago();
                }, 1000);

            } catch (err) {
                mensaje.textContent = "❌ Error: " + err.message;
                mensaje.classList.add('text-danger');
            }
        };
    }

    mostrarUsuarioLogueado() {
        if (!this.usuario) return;
        
        // Mostrar email en la navbar
        const nav = document.querySelector('.navbar-nav');
        let userItem = document.getElementById('user-info');
        
        if (!userItem) {
            userItem = document.createElement('li');
            userItem.className = 'nav-item';
            userItem.id = 'user-info';
            nav.appendChild(userItem);
        }
        
        userItem.innerHTML = `
            <span class="nav-link text-light">
                👤 ${this.usuario.email}
                <button class="btn btn-sm btn-outline-light ms-2" id="btn-logout">Salir</button>
            </span>
        `;

        document.getElementById('btn-logout').onclick = async () => {
            await supabase.auth.signOut();
            this.usuario = null;
            window.usuarioLogueado = false;
            userItem.remove();
            this.mostrarNotificacion('Sesión cerrada', 'info');
        };
    }

    // ===== PRODUCTOS DESDE SUPABASE =====
    async cargarProductosSupabase() {
        const { data, error } = await supabase
            .from('productos')
            .select('*');

        if (error) {
            console.error('Error cargando productos:', error);
            return;
        }

        this.productos = data;
        console.log(`✅ ${this.productos.length} productos cargados`);
        
        // Actualizar las cards con datos reales
        this.actualizarProductosEnHTML();
    }

    actualizarProductosEnHTML() {
        document.querySelectorAll('.product-card').forEach(card => {
            const id = card.getAttribute('data-id');
            const producto = this.productos.find(p => p.id === id);
            
            if (producto) {
                // Actualizar precio
                const precioElem = card.querySelector('.precio');
                if (precioElem) precioElem.textContent = `S/ ${producto.precio.toFixed(2)}`;
                
                // Actualizar stock si existe el elemento
                const stockElem = card.querySelector('.stock-value');
                if (stockElem) stockElem.textContent = producto.stock || 100;
            }
        });
    }

    // ===== CARRITO (igual que antes) =====
    cargarCarrito() {
        try {
            const data = localStorage.getItem('carritoCevicheria');
            if (data) this.carrito = JSON.parse(data);
        } catch(e) { console.error('Error cargando carrito', e); }
    }

    guardarCarrito() {
        try {
            localStorage.setItem('carritoCevicheria', JSON.stringify(this.carrito));
        } catch(e){ console.error('Error guardando carrito', e); }
    }

    initBotonesAgregar() {
        document.addEventListener('click', (e) => {
            if(e.target.classList.contains('btn-agregar') && !e.target.disabled){
                const card = e.target.closest('.product-card');
                if(card) this.agregarProductoCard(card, e.target);
            }

            if(e.target.id === 'modalBtnAgregar'){
                const btn = e.target;
                const dataId = btn.getAttribute('data-id');
                const dataNombre = btn.getAttribute('data-title');
                const dataPrecio = parseFloat(btn.getAttribute('data-price').replace('S/ ', '').replace(',', '')) || 0;
                
                this.agregarAlCarrito(dataId, dataNombre, dataPrecio, 1);
            }
        });
    }

    agregarProductoCard(card, boton){
        const id = card.getAttribute('data-id') || card.querySelector('h3, h5').textContent;
        const nombre = card.querySelector('h3, h5')?.textContent || 'Producto';
        const precioTexto = card.querySelector('.precio')?.textContent || card.querySelector('.fw-bold')?.textContent || '0';
        const precio = parseFloat(precioTexto.replace('S/ ', '').replace(',', '')) || 0;

        this.agregarAlCarrito(id, nombre, precio, 1);
        this.animarBotonAgregado(boton);
    }

    animarBotonAgregado(boton){
        const original = boton.textContent;
        boton.textContent = '✓ Agregado';
        boton.classList.add('agregado');
        setTimeout(() => { boton.textContent = original; boton.classList.remove('agregado'); }, 2000);
    }

    agregarAlCarrito(id, nombre, precio, cantidad){
        const itemExistente = this.carrito.find(i => i.id === id);
        if(itemExistente) itemExistente.cantidad += cantidad;
        else this.carrito.push({id, nombre, precio, cantidad});
        this.guardarCarrito();
        this.actualizarUI();
        this.mostrarNotificacion(`${nombre} agregado al carrito`, 'success');
    }

    initModalProducto(){
        const modal = document.getElementById('modalProducto');
        if(!modal) return;

        modal.addEventListener('show.bs.modal', (e)=>{
            const boton = e.relatedTarget;
            if(!boton) return;

            const title = boton.getAttribute('data-title');
            const price = boton.getAttribute('data-price');
            const img = boton.getAttribute('data-img');
            const desc = boton.getAttribute('data-desc');

            modal.querySelector('#modalTitle').textContent = title;
            modal.querySelector('#modalPrice').textContent = price;
            modal.querySelector('#modalImg').src = img;
            modal.querySelector('#modalDesc').textContent = desc;
            const modalBtn = modal.querySelector('#modalBtnAgregar');
            modalBtn.setAttribute('data-id', boton.closest('.product-card')?.getAttribute('data-id') || title);
            modalBtn.setAttribute('data-title', title);
            modalBtn.setAttribute('data-price', price);
        });
    }

    renderizarCarrito(){
        const cont = document.querySelector('.carrito-items');
        if(!cont) return;
        cont.innerHTML = '';
        if(this.carrito.length === 0){
            cont.innerHTML = `<p class="text-center text-muted">Tu carrito está vacío</p>`;
            this.actualizarTotales(0,0,0);
            return;
        }

        this.carrito.forEach(item=>{
            const subtotal = (item.precio * item.cantidad).toFixed(2);
            const div = document.createElement('div');
            div.className = 'item-carrito d-flex justify-content-between align-items-center mb-2';
            div.setAttribute('data-id', item.id);
            div.innerHTML = `
                <div>
                    <strong>${item.nombre}</strong><br>
                    S/ ${item.precio.toFixed(2)}
                </div>
                <div class="d-flex align-items-center">
                    <button class="btn btn-sm btn-outline-secondary btn-disminuir">-</button>
                    <span class="mx-2">${item.cantidad}</span>
                    <button class="btn btn-sm btn-outline-secondary btn-aumentar">+</button>
                    <button class="btn btn-sm btn-outline-danger ms-2 btn-eliminar">x</button>
                </div>
                <div><strong>S/ ${subtotal}</strong></div>
            `;
            cont.appendChild(div);
        });

        this.agregarEventosControles();
        this.calcularTotales();
    }

    agregarEventosControles(){
        document.querySelectorAll('.btn-aumentar').forEach(b=>{
            b.onclick = ()=> this.modificarCantidad(b.closest('.item-carrito'), 1);
        });
        document.querySelectorAll('.btn-disminuir').forEach(b=>{
            b.onclick = ()=> this.modificarCantidad(b.closest('.item-carrito'), -1);
        });
        document.querySelectorAll('.btn-eliminar').forEach(b=>{
            b.onclick = ()=> this.eliminarItem(b.closest('.item-carrito'));
        });
    }

    modificarCantidad(itemElem, cambio){
        const id = itemElem.getAttribute('data-id');
        const item = this.carrito.find(i=>i.id===id);
        if(!item) return;
        item.cantidad += cambio;
        if(item.cantidad <1) this.eliminarItem(itemElem);
        this.guardarCarrito();
        this.actualizarUI();
    }

    eliminarItem(itemElem){
        const id = itemElem.getAttribute('data-id');
        this.carrito = this.carrito.filter(i=>i.id!==id);
        this.guardarCarrito();
        this.actualizarUI();
    }

    calcularTotales(){
        const subtotal = this.carrito.reduce((acc,i)=>acc + i.precio*i.cantidad,0);
        const descuento = this.cuponAplicado ? subtotal*(this.cuponAplicado.descuento/100) : 0;
        const total = subtotal - descuento;
        this.actualizarTotales(subtotal,descuento,total);
    }

    actualizarTotales(subtotal,descuento,total){
        document.querySelector('.subtotal-valor').textContent = `S/ ${subtotal.toFixed(2)}`;
        document.querySelector('.descuento-valor').textContent = `S/ ${descuento.toFixed(2)}`;
        document.querySelector('.total-valor').textContent = `S/ ${total.toFixed(2)}`;
    }

    actualizarUI(){
        this.renderizarCarrito();
        this.actualizarContadorCarrito();
    }

    actualizarContadorCarrito(){
        const totalItems = this.carrito.reduce((acc,i)=>acc+i.cantidad,0);
        document.querySelectorAll('.carrito-contador').forEach(c=>{
            c.textContent = totalItems;
            c.style.display = totalItems>0?'inline-block':'none';
        });
    }

    initCuponDescuento(){
        document.getElementById('aplicar-cupon')?.addEventListener('click', ()=>{
            const code = document.getElementById('cupon-code')?.value.trim().toUpperCase();
            const msgElem = document.querySelector('.cupon-message');
            if(!code) { msgElem.textContent='Ingresa un cupón'; return; }
            if(this.cuponesValidos[code]){
                this.cuponAplicado = this.cuponesValidos[code];
                this.calcularTotales();
                msgElem.textContent = `Cupón aplicado: ${this.cuponAplicado.descripcion}`;
                msgElem.classList.remove('text-danger'); msgElem.classList.add('text-success');
            }else{
                this.cuponAplicado = null;
                this.calcularTotales();
                msgElem.textContent='Cupón inválido';
                msgElem.classList.remove('text-success'); msgElem.classList.add('text-danger');
            }
        });
    }

    initBotonesAccion(){
        document.querySelector('.btn-vaciar-carrito')?.addEventListener('click', ()=>{
            if(confirm('¿Deseas vaciar el carrito?')){
                this.carrito=[];
                this.cuponAplicado=null;
                this.guardarCarrito();
                this.actualizarUI();
            }
        });

        document.querySelector('.btn-checkout')?.addEventListener('click', () => {
            if (!window.usuarioLogueado) {
                const modalLoginEl = document.getElementById('modalLogin');
                const modalLogin = bootstrap.Modal.getOrCreateInstance(modalLoginEl);
                modalLogin.show();
                return;
            }
            this.procesarPago();
        });
    }

   // ===== PROCESAR PAGO Y GUARDAR EN SUPABASE =====
async procesarPago() {
    if(this.carrito.length === 0){ 
        this.mostrarNotificacion('El carrito está vacío', 'error');
        return; 
    }

    if (!this.usuario) {
        this.mostrarNotificacion('Debes iniciar sesión', 'error');
        return;
    }

    try {
        const subtotal = this.carrito.reduce((acc,i)=>acc + i.precio*i.cantidad,0);
        const descuento = this.cuponAplicado ? subtotal*(this.cuponAplicado.descuento/100) : 0;
        const total = subtotal - descuento;

        console.log('🔄 Creando pedido para usuario:', this.usuario.id);

        // 1. Crear el pedido CON user_id
        const { data: pedido, error: errorPedido } = await supabase
            .from('pedidos')
            .insert({
                user_id: this.usuario.id, // ← ESTA LÍNEA ES CRÍTICA
                total: total,
                descuento: descuento,
                cupon_usado: this.cuponAplicado ? Object.keys(this.cuponesValidos).find(k => this.cuponesValidos[k] === this.cuponAplicado) : null,
                estado: 'pendiente'
            })
            .select()
            .single();

        if (errorPedido) {
            console.error('❌ Error creando pedido:', errorPedido);
            throw errorPedido;
        }

        console.log('✅ Pedido creado:', pedido.id);

        // 2. Insertar items del pedido
        const items = this.carrito.map(item => ({
            pedido_id: pedido.id,
            producto_id: item.id,
            producto_nombre: item.nombre,
            cantidad: item.cantidad,
            precio_unitario: item.precio,
            subtotal: item.precio * item.cantidad
        }));

        const { error: errorItems } = await supabase
            .from('pedido_items')
            .insert(items);

        if (errorItems) {
            console.error('❌ Error insertando items:', errorItems);
            throw errorItems;
        }

        console.log('✅ Items del pedido insertados');

        // 3. Actualizar stock (opcional - solo si tu tabla productos tiene columna stock)
        for (const item of this.carrito) {
            const producto = this.productos.find(p => p.id === item.id);
            if (producto && producto.stock !== undefined) {
                const nuevoStock = producto.stock - item.cantidad;
                const { error: errorStock } = await supabase
                    .from('productos')
                    .update({ stock: nuevoStock })
                    .eq('id', item.id);
                
                if (errorStock) {
                    console.warn('⚠️ No se pudo actualizar stock para:', item.nombre, errorStock);
                }
            }
        }

        // 4. Limpiar carrito y mostrar éxito
        this.mostrarNotificacion(`✅ ¡Pedido #${pedido.id.slice(0,8)} creado! Total: S/ ${total.toFixed(2)}`, 'success');
        this.carrito = [];
        this.cuponAplicado = null;
        this.guardarCarrito();
        this.actualizarUI();

        // Recargar productos para actualizar stock
        await this.cargarProductosSupabase();

        // Cerrar modal de carrito si está abierto
        const modalCarrito = bootstrap.Modal.getInstance(document.getElementById('modalCarrito'));
        if (modalCarrito) modalCarrito.hide();

    } catch (err) {
        console.error('❌ Error procesando pago:', err);
        this.mostrarNotificacion('Error al procesar el pedido: ' + err.message, 'error');
    }
}

    // ===== HISTORIAL DE PEDIDOS =====
    initHistorialPedidos() {
        // Agregar botón de historial en el navbar
        const nav = document.querySelector('.navbar-nav');
        const historialLi = document.createElement('li');
        historialLi.className = 'nav-item';
        historialLi.innerHTML = `<a class="nav-link" href="#" id="btn-historial">Mis Pedidos</a>`;
        nav.appendChild(historialLi);

        document.getElementById('btn-historial').onclick = (e) => {
            e.preventDefault();
            this.mostrarHistorial();
        };
    }

    async mostrarHistorial() {
        if (!this.usuario) {
            this.mostrarNotificacion('Debes iniciar sesión para ver tu historial', 'error');
            return;
        }

        const { data: pedidos, error } = await supabase
            .from('pedidos')
            .select(`
                *,
                pedido_items (*)
            `)
            .eq('user_id', this.usuario.id)
            .order('created_at', { ascending: false });

        if (error) {
            console.error('Error cargando historial:', error);
            return;
        }

        // Crear modal para mostrar historial
        let modalHistorial = document.getElementById('modalHistorial');
        if (!modalHistorial) {
            modalHistorial = document.createElement('div');
            modalHistorial.className = 'modal fade';
            modalHistorial.id = 'modalHistorial';
            modalHistorial.innerHTML = `
                <div class="modal-dialog modal-lg">
                    <div class="modal-content">
                        <div class="modal-header">
                            <h5 class="modal-title">📦 Mis Pedidos</h5>
                            <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
                        </div>
                        <div class="modal-body" id="historial-body"></div>
                    </div>
                </div>
            `;
            document.body.appendChild(modalHistorial);
        }

        const body = document.getElementById('historial-body');
        if (pedidos.length === 0) {
            body.innerHTML = '<p class="text-center text-muted">No tienes pedidos aún</p>';
        } else {
            body.innerHTML = pedidos.map(p => `
                <div class="card mb-3">
                    <div class="card-body">
                        <h6>Pedido #${p.id.slice(0,8)}</h6>
                        <p class="small text-muted">${new Date(p.created_at).toLocaleString('es-PE')}</p>
                        <p><strong>Total:</strong> S/ ${p.total.toFixed(2)} ${p.descuento > 0 ? `(Desc: S/ ${p.descuento.toFixed(2)})` : ''}</p>
                        <p><strong>Estado:</strong> <span class="badge bg-warning">${p.estado}</span></p>
                        <hr>
                        <strong>Productos:</strong>
                        <ul class="small">
                            ${p.pedido_items.map(i => `<li>${i.producto_nombre} x${i.cantidad} - S/ ${i.subtotal.toFixed(2)}</li>`).join('')}
                        </ul>
                    </div>
                </div>
            `).join('');
        }

        const modal = new bootstrap.Modal(modalHistorial);
        modal.show();
    }

    initFiltrosCategorias(){
        document.querySelectorAll('button[data-filter]').forEach(btn=>{
            btn.addEventListener('click', ()=>{
                const filter = btn.getAttribute('data-filter');
                document.querySelectorAll('.producto, .categoria-productos').forEach(el=>{
                    if(filter==='all'){
                        el.style.display='';
                    }else{
                        const cat = el.getAttribute('data-cat') || el.id;
                        el.style.display = (cat===filter || el.querySelector(`[data-cat="${filter}"]`))?'':'none';
                    }
                });
            });
        });
    }

    mostrarNotificacion(msg, tipo='info'){
        let container = document.getElementById('notificaciones-container');
        if(!container){
            container = document.createElement('div');
            container.id = 'notificaciones-container';
            container.style.position = 'fixed';
            container.style.top = '20px';
            container.style.right = '20px';
            container.style.zIndex = '9999';
            container.style.display = 'flex';
            container.style.flexDirection = 'column';
            container.style.gap = '10px';
            document.body.appendChild(container);
        }

        const notif = document.createElement('div');
        notif.textContent = msg;
        notif.style.padding = '12px 20px';
        notif.style.borderRadius = '10px';
        notif.style.color = '#fff';
        notif.style.fontWeight = 'bold';
        notif.style.boxShadow = '0 4px 10px rgba(0,0,0,0.2)';
        notif.style.opacity = '0';
        notif.style.transition = 'opacity 0.5s, transform 0.5s';
        notif.style.transform = 'translateY(-20px)';

        if(tipo==='success') notif.style.backgroundColor = '#4CAF50';
        else if(tipo==='error') notif.style.backgroundColor = '#f44336';
        else notif.style.backgroundColor = '#2196F3';

        container.appendChild(notif);

        requestAnimationFrame(() => {
            notif.style.opacity = '1';
            notif.style.transform = 'translateY(0)';
        });

        setTimeout(()=>{
            notif.style.opacity = '0';
            notif.style.transform = 'translateY(-20px)';
            setTimeout(()=> notif.remove(), 500);
        }, 3000);
    }
}

// ===== Inicializar =====
document.addEventListener('DOMContentLoaded', ()=> {
    window.carritoCevicheria = new CarritoCevicheria();
});
