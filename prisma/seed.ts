import 'dotenv/config';
import { EtapaOportunidad, PrismaClient, TipoTarea } from '@prisma/client';
import { genSaltSync, hashSync } from 'bcryptjs';

// ---------------------------------------------------------------------------
// Datos de demo del CRM. Idempotente: los usuarios se crean con upsert y los
// datos de negocio solo se insertan si la base no tiene clientes todavia.
// Fechas relativas a hoy (siempre hay tareas vencidas, de hoy y futuras).
// ---------------------------------------------------------------------------

const prisma = new PrismaClient();
const PASSWORD = 'Demo123456';

const days = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    d.setHours(10, 0, 0, 0);
    return d;
};

type ClienteSeed = {
    nombre: string;
    empresa: string;
    email: string;
    telefono: string;
    direccion: string;
    estado?: 'ACTIVO' | 'INACTIVO';
    vendedor: 'carlos' | 'mariana';
    contactos: { nombre: string; cargo: string; email: string; telefono: string }[];
    oportunidades: {
        titulo: string;
        descripcion: string;
        monto: number;
        etapa: EtapaOportunidad;
        cierreEnDias: number | null;
        notas: string[];
        tareas: { titulo: string; tipo: TipoTarea; venceEnDias: number; completada?: boolean }[];
    }[];
    notasCliente?: string[];
};

const CLIENTES: ClienteSeed[] = [
    {
        nombre: 'Laura Garza',
        empresa: 'Distribuidora Norte SA de CV',
        email: 'compras@distnorte.mx',
        telefono: '81 1234 5678',
        direccion: 'Av. Constitucion 1200, Monterrey, NL',
        vendedor: 'carlos',
        contactos: [
            { nombre: 'Laura Garza', cargo: 'Gerente de Compras', email: 'laura.garza@distnorte.mx', telefono: '81 1234 5678' },
            { nombre: 'Ruben Salinas', cargo: 'Jefe de TI', email: 'ruben.salinas@distnorte.mx', telefono: '81 1234 5690' },
        ],
        oportunidades: [
            {
                titulo: 'Licencias CRM 50 usuarios',
                descripcion: 'Implementacion del CRM para el equipo comercial de 50 personas.',
                monto: 185000,
                etapa: 'NEGOCIACION',
                cierreEnDias: 20,
                notas: [
                    'Laura pidio 10% de descuento si firmamos antes de fin de mes. Quedamos en mandarle la propuesta ajustada el viernes.',
                    'Ruben (TI) quiere una demo tecnica de la integracion con su ERP la proxima semana.',
                ],
                tareas: [
                    { titulo: 'Enviar propuesta con descuento', tipo: 'EMAIL', venceEnDias: 2 },
                    { titulo: 'Demo tecnica con TI', tipo: 'REUNION', venceEnDias: 6 },
                ],
            },
            {
                titulo: 'Capacitacion presencial',
                descripcion: 'Dos jornadas de capacitacion en sitio.',
                monto: 32000,
                etapa: 'PROPUESTA',
                cierreEnDias: 35,
                notas: ['Les interesa, pero lo quieren condicionado a cerrar las licencias primero.'],
                tareas: [{ titulo: 'Llamar para confirmar fechas de capacitacion', tipo: 'LLAMADA', venceEnDias: -3 }],
            },
        ],
    },
    {
        nombre: 'Jorge Medina',
        empresa: 'Grupo Constructor Medina',
        email: 'jmedina@gcmedina.com',
        telefono: '33 3611 2200',
        direccion: 'Av. Vallarta 5500, Zapopan, Jal',
        vendedor: 'mariana',
        contactos: [{ nombre: 'Jorge Medina', cargo: 'Director General', email: 'jmedina@gcmedina.com', telefono: '33 3611 2200' }],
        oportunidades: [
            {
                titulo: 'Modulo de proyectos y cotizaciones',
                descripcion: 'Seguimiento de obras y cotizaciones a clientes.',
                monto: 98000,
                etapa: 'CONTACTADO',
                cierreEnDias: 60,
                notas: ['Primera llamada: tienen todo en Excel y pierden cotizaciones. Pidio que le mandemos casos de exito de constructoras.'],
                tareas: [{ titulo: 'Enviar casos de exito de constructoras', tipo: 'EMAIL', venceEnDias: 0 }],
            },
        ],
    },
    {
        nombre: 'Patricia Robles',
        empresa: 'Clinica Dental Sonrie',
        email: 'contacto@sonrie.mx',
        telefono: '55 5512 3344',
        direccion: 'Insurgentes Sur 1800, CDMX',
        vendedor: 'mariana',
        contactos: [{ nombre: 'Patricia Robles', cargo: 'Administradora', email: 'patricia@sonrie.mx', telefono: '55 5512 3344' }],
        oportunidades: [
            {
                titulo: 'Agenda y seguimiento de pacientes',
                descripcion: 'CRM para recordatorios y seguimiento de tratamientos.',
                monto: 45000,
                etapa: 'GANADA',
                cierreEnDias: -7,
                notas: ['Firmo el contrato. Arranque de implementacion el lunes.'],
                tareas: [
                    { titulo: 'Kickoff de implementacion', tipo: 'REUNION', venceEnDias: -5, completada: true },
                    { titulo: 'Llamada de seguimiento a 30 dias', tipo: 'LLAMADA', venceEnDias: 23 },
                ],
            },
        ],
    },
    {
        nombre: 'Ricardo Fuentes',
        empresa: 'Transportes Fuentes',
        email: 'rfuentes@tfuentes.com.mx',
        telefono: '222 245 9988',
        direccion: 'Blvd. Hermanos Serdan 300, Puebla, Pue',
        vendedor: 'carlos',
        contactos: [{ nombre: 'Ricardo Fuentes', cargo: 'Dueno', email: 'rfuentes@tfuentes.com.mx', telefono: '222 245 9988' }],
        oportunidades: [
            {
                titulo: 'CRM flotillas',
                descripcion: 'Gestion de clientes de transporte de carga.',
                monto: 120000,
                etapa: 'PERDIDA',
                cierreEnDias: -15,
                notas: ['Decidieron irse con la competencia por precio. Dijo que lo reconsideraria el proximo ano.'],
                tareas: [],
            },
        ],
    },
    {
        nombre: 'Elena Castillo',
        empresa: 'Moda Castillo Boutique',
        email: 'elena@modacastillo.mx',
        telefono: '998 887 1122',
        direccion: 'Av. Tulum 230, Cancun, QRoo',
        vendedor: 'mariana',
        contactos: [{ nombre: 'Elena Castillo', cargo: 'Propietaria', email: 'elena@modacastillo.mx', telefono: '998 887 1122' }],
        oportunidades: [
            {
                titulo: 'Programa de lealtad',
                descripcion: 'CRM con puntos y campanas por WhatsApp.',
                monto: 28000,
                etapa: 'NUEVO',
                cierreEnDias: 45,
                notas: ['Llego por el formulario web. Pregunta si se integra con su punto de venta.'],
                tareas: [{ titulo: 'Primera llamada de descubrimiento', tipo: 'LLAMADA', venceEnDias: 1 }],
            },
        ],
    },
    {
        nombre: 'Fernando Ibarra',
        empresa: 'Agroindustrias del Bajio',
        email: 'fibarra@agrobajio.com',
        telefono: '477 712 4455',
        direccion: 'Carretera Leon-Silao km 5, Leon, Gto',
        vendedor: 'carlos',
        contactos: [
            { nombre: 'Fernando Ibarra', cargo: 'Director Comercial', email: 'fibarra@agrobajio.com', telefono: '477 712 4455' },
            { nombre: 'Monica Lara', cargo: 'Coordinadora de Ventas', email: 'mlara@agrobajio.com', telefono: '477 712 4460' },
        ],
        oportunidades: [
            {
                titulo: 'CRM + app movil para vendedores de campo',
                descripcion: '35 vendedores en ruta, requieren modo offline.',
                monto: 240000,
                etapa: 'PROPUESTA',
                cierreEnDias: 30,
                notas: [
                    'Se envio la propuesta. Fernando la revisara con finanzas; pidio llamarle el jueves.',
                    'Monica comento que el modo offline es indispensable, sin eso no avanzan.',
                ],
                tareas: [
                    { titulo: 'Llamar a Fernando para revisar propuesta', tipo: 'LLAMADA', venceEnDias: -1 },
                    { titulo: 'Confirmar con producto el soporte offline', tipo: 'OTRO', venceEnDias: 3 },
                ],
            },
        ],
    },
    {
        nombre: 'Gabriela Soto',
        empresa: 'Despacho Contable Soto y Asociados',
        email: 'gsoto@sotoasociados.mx',
        telefono: '442 215 7788',
        direccion: 'Av. Zaragoza 45, Queretaro, Qro',
        estado: 'INACTIVO',
        vendedor: 'mariana',
        contactos: [{ nombre: 'Gabriela Soto', cargo: 'Socia', email: 'gsoto@sotoasociados.mx', telefono: '442 215 7788' }],
        oportunidades: [],
        notasCliente: ['Cliente sin actividad desde hace 6 meses. Cancelo la renovacion por recorte de presupuesto.'],
    },
    {
        nombre: 'Hector Villarreal',
        empresa: 'Escuela Tecnica Villarreal',
        email: 'direccion@etvillarreal.edu.mx',
        telefono: '614 410 2030',
        direccion: 'Calle 10 No. 400, Chihuahua, Chih',
        vendedor: 'carlos',
        contactos: [{ nombre: 'Hector Villarreal', cargo: 'Director', email: 'direccion@etvillarreal.edu.mx', telefono: '614 410 2030' }],
        oportunidades: [
            {
                titulo: 'CRM para admisiones',
                descripcion: 'Seguimiento de prospectos de alumnos.',
                monto: 56000,
                etapa: 'NEGOCIACION',
                cierreEnDias: 10,
                notas: ['Aceptaron el precio, solo falta que el consejo apruebe. Hector dijo que nos confirma la proxima semana.'],
                tareas: [{ titulo: 'Seguimiento aprobacion del consejo', tipo: 'EMAIL', venceEnDias: 7 }],
            },
        ],
    },
];

async function main() {
    const password = hashSync(PASSWORD, genSaltSync());
    const users = {
        admin: await prisma.user.upsert({
            where: { email: 'admin@crm.com' },
            update: {},
            create: { name: 'Administrador', email: 'admin@crm.com', password, role: 'ADMIN' },
        }),
        carlos: await prisma.user.upsert({
            where: { email: 'carlos@crm.com' },
            update: {},
            create: { name: 'Carlos Herrera', email: 'carlos@crm.com', password, role: 'VENDEDOR' },
        }),
        mariana: await prisma.user.upsert({
            where: { email: 'mariana@crm.com' },
            update: {},
            create: { name: 'Mariana Lopez', email: 'mariana@crm.com', password, role: 'VENDEDOR' },
        }),
    };

    if ((await prisma.cliente.count()) > 0) {
        console.log('Ya hay clientes en la base; no se insertan datos de demo otra vez.');
        return;
    }

    let counts = { clientes: 0, contactos: 0, oportunidades: 0, tareas: 0, notas: 0 };
    for (const c of CLIENTES) {
        const userId = users[c.vendedor].id;
        const cliente = await prisma.cliente.create({
            data: {
                nombre: c.nombre,
                empresa: c.empresa,
                email: c.email,
                telefono: c.telefono,
                direccion: c.direccion,
                estado: c.estado ?? 'ACTIVO',
                userId,
                contactos: { create: c.contactos },
            },
        });
        counts.clientes++;
        counts.contactos += c.contactos.length;

        for (const contenido of c.notasCliente ?? []) {
            await prisma.nota.create({ data: { contenido, clienteId: cliente.id, userId } });
            counts.notas++;
        }

        for (const o of c.oportunidades) {
            const op = await prisma.oportunidad.create({
                data: {
                    titulo: o.titulo,
                    descripcion: o.descripcion,
                    monto: o.monto,
                    etapa: o.etapa,
                    fechaCierreEstimada: o.cierreEnDias === null ? null : days(o.cierreEnDias),
                    clienteId: cliente.id,
                    userId,
                },
            });
            counts.oportunidades++;
            for (const contenido of o.notas) {
                await prisma.nota.create({ data: { contenido, clienteId: cliente.id, oportunidadId: op.id, userId } });
                counts.notas++;
            }
            for (const t of o.tareas) {
                await prisma.tarea.create({
                    data: {
                        titulo: t.titulo,
                        tipo: t.tipo,
                        fechaVencimiento: days(t.venceEnDias),
                        completada: t.completada ?? false,
                        clienteId: cliente.id,
                        oportunidadId: op.id,
                        userId,
                    },
                });
                counts.tareas++;
            }
        }
    }
    console.log(`Demo creada (password de todos: ${PASSWORD}):`, counts);
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
