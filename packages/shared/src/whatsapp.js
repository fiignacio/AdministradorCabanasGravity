/**
 * Normalizes a Chilean or international phone number to WhatsApp E.164 digits without '+'.
 *
 * @param {string|null|undefined} phone - Raw phone string.
 * @returns {string} Digits-only phone number suitable for wa.me links, or empty string.
 */
export const formatWhatsAppNumber = (phone) => {
  if (!phone) return '';
  let cleaned = phone.replace(/\D/g, '');
  if (cleaned.startsWith('0')) {
    cleaned = cleaned.substring(1);
  }
  if (cleaned.length === 9 && cleaned.startsWith('9')) {
    return `56${cleaned}`;
  }
  if (cleaned.startsWith('56') && cleaned.length >= 11) {
    return cleaned;
  }
  return cleaned;
};

/**
 * Builds a complete `https://wa.me/...` URL with URI-encoded message text.
 *
 * @param {string} phone - Destination phone number.
 * @param {string} message - Plain text WhatsApp message.
 * @returns {string} Full wa.me link or empty string when phone is invalid.
 */
export const generateWhatsAppLink = (phone, message) => {
  const formattedPhone = formatWhatsAppNumber(phone);
  if (!formattedPhone) return '';
  const encodedMessage = encodeURIComponent(message);
  return `https://wa.me/${formattedPhone}?text=${encodedMessage}`;
};

/**
 * Generates a localized WhatsApp message for cabin reservations based on the chosen template.
 *
 * @param {object} res - Cabin reservation record.
 * @param {string} cabinName - Cabin display name.
 * @param {'confirmation' | 'checkin' | 'checkout' | 'payment'} [template='confirmation'] - Template key.
 * @param {string} [businessName='Cabañas Manuara'] - Official business name.
 * @returns {string} Formatted WhatsApp message ready for URL encoding.
 */
export const generateCabinMessage = (
  res,
  cabinName,
  template = 'confirmation',
  businessName = 'Cabañas Manuara'
) => {
  const deposit = Number(res?.depositAmount || 0);
  const total = Number(res?.totalCost || 0);
  const balance = Math.max(0, total - deposit);
  const client = res?.clientName || 'Estimado/a';
  const accommodation = cabinName || 'tu cabaña';

  if (template === 'checkin') {
    return `¡Hola *${client}*! 👋\nTe escribimos de ${businessName} para recordar que tu Check-In en *${accommodation}* está programado para el *${res?.startDate || ''}* (desde las 14:00 hrs).\n\n✈️ Si ya tienes tu horario de vuelo LATAM, confírmanoslo para esperarte en el Aeropuerto Mataveri con traslado gratuito.\n¡Te esperamos!`;
  }

  if (template === 'checkout') {
    return `¡Hola *${client}*! 👋\nTe escribimos de ${businessName} para recordar que tu Check-Out de *${accommodation}* es el *${res?.endDate || ''}* hasta las 11:00 hrs.\n\nPor favor avísanos tu horario de salida para coordinar el traslado al aeropuerto. ¡Muchas gracias por alojarte con nosotros!`;
  }

  if (template === 'payment') {
    return `¡Hola *${client}*! 👋\nTe escribimos de ${businessName} para recordarte que tienes un saldo pendiente por tu estadía en *${accommodation}*.\n\n💰 *Saldo a pagar:* $${balance.toLocaleString('es-CL')}\n\nQuedamos atentos al comprobante de transferencia. ¡Saludos!`;
  }

  let msg = `¡Hola *${client}*! 👋\nTe escribimos de ${businessName} para compartir los detalles de tu estadía en *${accommodation}*.\n\n`;
  msg += `📅 *Fechas:* Check-In ${res?.startDate || ''} - Check-Out ${res?.endDate || ''}\n`;
  msg += `💰 *Total:* $${total.toLocaleString('es-CL')}\n`;
  if (deposit > 0) {
    msg += `✅ *Abono registrado:* $${deposit.toLocaleString('es-CL')}\n`;
    if (balance > 0) {
      msg += `⏳ *Saldo pendiente:* $${balance.toLocaleString('es-CL')}\n`;
    }
  }
  msg += `\n¡Gracias por elegir ${businessName}!`;
  return msg;
};

/**
 * Generates a localized WhatsApp message for vehicle rental reservations.
 *
 * @param {object} res - Car reservation record.
 * @param {string} carName - Vehicle display name.
 * @param {'confirmation' | 'checkin' | 'checkout' | 'payment'} [template='confirmation'] - Template key.
 * @param {string} [businessName='Cabañas Manuara'] - Official business name.
 * @returns {string} Formatted WhatsApp message.
 */
export const generateCarMessage = (res, carName, template = 'confirmation', businessName = 'Cabañas Manuara') => {
  const deposit = res.depositAmount || 0;
  const total = res.totalCost || 0;
  const balance = total - deposit;
  const client = res.clientName || 'Estimado/a';

  if (template === 'checkin') {
    return `¡Hola *${client}*! 👋\nTe escribimos de ${businessName} para recordar que la fecha de entrega de tu vehículo (*${carName}*) está programada para hoy o mañana (*${res.startDate}*).\n\n🚗 *Vehículo:* ${carName}\nPor favor confírmanos tu hora aproximada de llegada para coordinar el retiro.\n¡Te esperamos!`;
  }

  if (template === 'checkout') {
    return `¡Hola *${client}*! 👋\nTe escribimos de ${businessName} para recordarte que la fecha de devolución del vehículo (*${carName}*) es el *${res.endDate}*.\n\nPor favor avísanos si necesitas extensión o coordinar el punto de entrega. ¡Muchas gracias!`;
  }

  if (template === 'payment') {
    return `¡Hola *${client}*! 👋\nTe escribimos de ${businessName} para recordarte que tienes un saldo pendiente por el arriendo del vehículo *${carName}*.\n\n💰 *Saldo a pagar:* $${balance.toLocaleString('es-CL')}\n\nQuedamos atentos al comprobante de transferencia. ¡Saludos!`;
  }

  let msg = `¡Hola *${client}*! 👋\nTe escribimos de ${businessName} para confirmar tu arriendo del vehículo *${carName}*.\n\n`;
  msg += `📅 *Fechas:* Retiro el ${res.startDate} - Devolución el ${res.endDate}\n`;
  msg += `💰 *Total:* $${total.toLocaleString('es-CL')}\n`;
  if (deposit > 0) {
    msg += `✅ *Abono registrado:* $${deposit.toLocaleString('es-CL')}\n`;
    if (balance > 0) {
      msg += `⏳ *Saldo pendiente:* $${balance.toLocaleString('es-CL')}\n`;
    }
  }
  msg += `\n¡Gracias por preferirnos!`;
  return msg;
};

/**
 * Generates a localized WhatsApp message for guided tour bookings.
 *
 * @param {object} res - Tour reservation record.
 * @param {string} tourName - Tour display name.
 * @param {'confirmation' | 'reminder' | 'payment'} [template='confirmation'] - Template key.
 * @param {string} [businessName='Cabañas Manuara'] - Official business name.
 * @returns {string} Formatted WhatsApp message.
 */
export const generateTourMessage = (res, tourName, template = 'confirmation', businessName = 'Cabañas Manuara') => {
  const total = res.totalCost || 0;
  const client = res.clientName || 'Estimado/a';

  if (template === 'reminder') {
    return `¡Hola *${client}*! 👋\nTe recordamos de ${businessName} que tu tour *${tourName}* (${res.paxCount || 1} Pax) está agendado para el *${res.date}* a las *${res.time || '09:00'}*.\n\n📍 *Recomendaciones:* Llegar 10 minutos antes, traer calzado cómodo, bloqueador solar y agua.\n\n¿Nos confirmas tu asistencia? ¡Nos vemos pronto! 🧭`;
  }

  if (template === 'payment') {
    return `¡Hola *${client}*! 👋\nTe escribimos de ${businessName} para recordarte que tienes un saldo pendiente por la reserva del tour *${tourName}*.\n\n💰 *Total:* $${total.toLocaleString('es-CL')}\n\nQuedamos atentos a tu confirmación. ¡Muchas gracias!`;
  }

  let msg = `¡Hola *${client}*! 👋\nTe escribimos de ${businessName} para enviar los detalles de tu reserva de tour.\n\n`;
  msg += `🧭 *Tour:* ${tourName}\n`;
  msg += `📅 *Fecha:* ${res.date} a las ${res.time || '09:00'}\n`;
  msg += `👥 *Pasajeros:* ${res.paxCount || 1} Pax\n`;
  msg += `💰 *Total:* $${total.toLocaleString('es-CL')}\n\n`;
  msg += `¡Quedamos muy atentos a tu salida!`;
  return msg;
};

/**
 * Generates a WhatsApp message sharing a formal stay quotation PDF link.
 *
 * @param {string} titular - Primary guest name.
 * @param {string} [pdfUrl=''] - Signed URL to the quote PDF.
 * @param {string} [businessName='Cabañas Manuara'] - Official business name.
 * @returns {string} Formatted WhatsApp message.
 */
export const generateQuoteMessage = (titular, pdfUrl = '', businessName = 'Cabañas Manuara') => {
  let msg = `¡Hola ${titular ? '*' + titular + '*' : 'estimado/a'}! 👋\nTe envío la cotización formal de tu estadía en ${businessName}, incluyendo el desglose detallado de huéspedes y extras.\n\n`;
  if (pdfUrl) {
    msg += `📄 *Ver y descargar Cotización:* ${pdfUrl}\n\n`;
  }
  msg += `Revisa el documento y cualquier duda me avisas para poder agendar tu reserva. ¡Quedo atento/a!`;
  return msg;
};

/**
 * Generates a WhatsApp message sharing a formal invitation letter PDF link.
 *
 * @param {string} titular - Primary guest name.
 * @param {string} [pdfUrl=''] - Signed URL to the invitation PDF.
 * @param {string} [businessName='Cabañas Manuara'] - Official business name.
 * @returns {string} Formatted WhatsApp message.
 */
export const generateInvitationMessage = (titular, pdfUrl = '', businessName = 'Cabañas Manuara') => {
  let msg = `¡Hola ${titular ? '*' + titular + '*' : 'estimado/a'}! 👋\nTe envío la Carta de Invitación y el Registro de Pasajeros para tu estadía en ${businessName}.\n\n`;
  if (pdfUrl) {
    msg += `📄 *Ver y descargar Carta de Invitación:* ${pdfUrl}\n\n`;
  }
  msg += `Este documento es útil para agilizar tu llegada y certificar tu reserva. ¡Te esperamos!`;
  return msg;
};

/**
 * Builds the structured pending pre-reservation summary sent from the public web portal to admin WhatsApp.
 *
 * @param {object} params - Pre-reservation summary fields.
 * @returns {string} Structured WhatsApp request message marked as pending manual approval.
 */
export const generatePublicRequestMessage = ({
  clientName,
  clientPhone,
  cabinName,
  startDate,
  endDate,
  nights,
  adults,
  childrenCount,
  babiesCount,
  carName,
  carDays,
  grandTotal,
  deposit50,
  notes,
  businessName = 'Cabañas Manuara'
}) => {
  let msg = `*SOLICITUD DE RESERVA - ${businessName.toUpperCase()}*\n`;
  msg += `----------------------------------------\n`;
  msg += `🏡 *Alojamiento:* ${cabinName}\n`;
  msg += `📅 *Check-In:* ${startDate}\n`;
  msg += `📅 *Check-Out:* ${endDate} (${nights} ${nights === 1 ? 'noche' : 'noches'})\n`;
  msg += `👥 *Pasajeros:* ${adults} Adultos`;
  if (childrenCount > 0) msg += `, ${childrenCount} Niños`;
  if (babiesCount > 0) msg += `, ${babiesCount} Bebés`;
  msg += `\n`;
  if (carName) {
    msg += `🚗 *Vehículo Solicitado:* ${carName} (${carDays} ${carDays === 1 ? 'día' : 'días'})\n`;
  }
  msg += `💰 *Total Estimado:* $${grandTotal.toLocaleString('es-CL')}\n`;
  msg += `💳 *Abono 50% Sugerido:* $${deposit50.toLocaleString('es-CL')}\n`;
  msg += `----------------------------------------\n`;
  msg += `👤 *Cliente:* ${clientName || 'No especificado'}\n`;
  msg += `📞 *Teléfono:* ${clientPhone || 'No especificado'}\n`;
  if (notes) {
    msg += `📝 *Notas / Solicitudes:* ${notes}\n`;
  }
  msg += `----------------------------------------\n`;
  msg += `⚠️ *Estado:* Solicitud Pendiente de Confirmación por Administración`;
  return msg;
};
