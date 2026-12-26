import { useState, useMemo, useCallback, useRef } from 'react';
import { format, differenceInDays, addDays, parseISO } from 'date-fns';
import {
  generateWhatsAppLink,
  generatePublicRequestMessage,
  isHighSeason as isHighSeasonUtil,
  calculateQuoteCabinCost,
  calculateReservationCost
} from '@cabanas/shared';
import { usePublicStore } from '../store/usePublicStore';

/**
 * Manages public cabin availability checks, night-by-night pricing,
 * and atomic pending booking request submission for the public web portal.
 *
 * @param {object} params - Hook parameters.
 * @param {string} params.brandName - Official business name.
 * @param {string} params.cleanPhoneDigits - Normalized WhatsApp destination digits.
 * @param {() => void} params.onOpenDialog - Callback that opens the native booking dialog.
 * @param {(msg: string) => void} params.announceStatus - Accessible live-region announcer.
 * @returns {object} Quote state, derived totals, and booking handlers.
 */
export function useBookingQuote({ brandName, cleanPhoneDigits, onOpenDialog, announceStatus }) {
  const {
    cabins,
    prices,
    seasonConfig,
    discountConfig,
    occupiedCabinSlots,
    submitBookingRequest
  } = usePublicStore();

  const today = format(new Date(), 'yyyy-MM-dd');
  const twoDaysLater = format(addDays(new Date(), 2), 'yyyy-MM-dd');
  const isSubmittingRef = useRef(false);

  const [dateMode, setDateMode] = useState('dates');
  const [seasonType, setSeasonType] = useState('low');
  const [customNights, setCustomNights] = useState(3);
  const [startDateStr, setStartDateStr] = useState(today);
  const [endDateStr, setEndDateStr] = useState(twoDaysLater);

  const [adults, setAdults] = useState(2);
  const [childrenCount, setChildrenCount] = useState(0);
  const [babiesCount, setBabiesCount] = useState(0);
  const [selectedCabinId, setSelectedCabinId] = useState('all');

  const [clientName, setClientName] = useState('');
  const [reqClientPhone, setReqClientPhone] = useState('');
  const [reqEmail, setReqEmail] = useState('');
  const [reqNotes, setReqNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [requestSuccess, setRequestSuccess] = useState(false);

  const sDate = parseISO(startDateStr);
  const eDate = parseISO(endDateStr);
  const nightsCalculated = Math.max(1, differenceInDays(eDate, sDate) || 1);
  const nights = dateMode === 'season' ? Math.max(1, Number(customNights)) : nightsCalculated;
  const payingGuests = adults + childrenCount;
  const totalGuests = payingGuests + babiesCount;

  const isHighSeason = useMemo(() => {
    if (dateMode === 'season') return seasonType === 'high';
    if (!startDateStr) return false;
    return isHighSeasonUtil(startDateStr, seasonConfig);
  }, [dateMode, seasonType, startDateStr, seasonConfig]);

  const isCabinAvailable = useCallback(
    (cabinId) =>
      !occupiedCabinSlots.some(
        (slot) =>
          String(slot.resourceId) === String(cabinId) &&
          slot.startDate < endDateStr &&
          slot.endDate > startDateStr
      ),
    [occupiedCabinSlots, startDateStr, endDateStr]
  );

  const availableCabins = useMemo(
    () => cabins.filter((cabin) => isCabinAvailable(cabin.id)),
    [cabins, isCabinAvailable]
  );

  const activeCabin = useMemo(() => {
    if (selectedCabinId === 'all') {
      return availableCabins.find((c) => Number(c.maxCapacity || 0) >= payingGuests) || null;
    }
    return cabins.find((c) => String(c.id) === String(selectedCabinId)) || null;
  }, [selectedCabinId, availableCabins, cabins, payingGuests]);

  const activeCabinIsAvailable = activeCabin ? isCabinAvailable(activeCabin.id) : false;
  const activeCabinExceedsCapacity = Boolean(
    activeCabin && payingGuests > Number(activeCabin.maxCapacity || 0)
  );

  const cabinTotalCost = useMemo(() => {
    if (dateMode === 'dates') {
      return calculateReservationCost(
        startDateStr,
        endDateStr,
        adults,
        childrenCount,
        prices,
        seasonConfig,
        discountConfig
      );
    }
    return calculateQuoteCabinCost({
      nights,
      adults,
      children: childrenCount,
      isHighSeason,
      prices,
      discountConfig
    });
  }, [
    dateMode,
    startDateStr,
    endDateStr,
    nights,
    adults,
    childrenCount,
    isHighSeason,
    prices,
    seasonConfig,
    discountConfig
  ]);

  const grandTotal = cabinTotalCost;
  const deposit50 = Math.round(grandTotal * 0.5);

  const handleOpenRequestModal = () => {
    if (dateMode === 'season') {
      setDateMode('dates');
      announceStatus('Selecciona tus fechas exactas de llegada y salida para solicitar la pre-reserva.');
      return;
    }
    setSubmitError('');
    setRequestSuccess(false);
    onOpenDialog();
  };

  const validateRequestBeforeSubmit = () => {
    if (dateMode !== 'dates') {
      return 'Selecciona fechas exactas de llegada y salida para enviar tu solicitud.';
    }
    if (!startDateStr || !endDateStr || startDateStr < today || endDateStr <= startDateStr) {
      return 'Las fechas seleccionadas no son válidas. No se permiten fechas pasadas.';
    }
    if (!activeCabin || !activeCabinIsAvailable || activeCabinExceedsCapacity) {
      return 'Selecciona una cabaña disponible con capacidad suficiente para tus huéspedes.';
    }
    if (!clientName.trim() || !reqClientPhone.trim()) {
      return 'Ingresa tu nombre y teléfono o WhatsApp para continuar.';
    }
    return '';
  };

  const handleConfirmRequest = async (e) => {
    e.preventDefault();
    if (isSubmittingRef.current || isSubmitting) return;
    setSubmitError('');

    const validationError = validateRequestBeforeSubmit();
    if (validationError) {
      setSubmitError(validationError);
      return;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);

    try {
      const result = await submitBookingRequest({
        cabinId: String(activeCabin.id),
        clientName: clientName.trim(),
        clientPhone: reqClientPhone.trim(),
        startDate: startDateStr,
        endDate: endDateStr,
        adults: Number(adults),
        childrenCount: Number(childrenCount),
        babiesCount: Number(babiesCount),
        totalCost: grandTotal,
        depositAmount: deposit50,
        notes: `Solicitud Web Pública | Email: ${reqEmail || 'N/I'} | Notas: ${reqNotes || 'Sin notas'}`
      });

      if (!result.ok) {
        setSubmitError(result.error || 'No pudimos registrar la solicitud. Intenta nuevamente.');
        return;
      }

      const confirmedTotal = Number(result.data?.totalCost ?? grandTotal);
      const confirmedDeposit = Number(result.data?.depositAmount ?? deposit50);
      const waMsg = generatePublicRequestMessage({
        clientName: clientName.trim(),
        clientPhone: reqClientPhone.trim(),
        cabinName: activeCabin.name,
        startDate: format(sDate, 'dd/MM/yyyy'),
        endDate: format(eDate, 'dd/MM/yyyy'),
        nights,
        adults,
        childrenCount,
        babiesCount,
        grandTotal: confirmedTotal,
        deposit50: confirmedDeposit,
        notes: reqNotes,
        businessName: brandName
      });

      const waUrl = generateWhatsAppLink(cleanPhoneDigits, waMsg);
      if (waUrl) {
        window.open(waUrl, '_blank', 'noopener,noreferrer');
      }

      setRequestSuccess(true);
      announceStatus('Solicitud de pre-reserva registrada en estado pendiente.');
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return {
    today,
    cabins,
    seasonConfig,
    dateMode,
    setDateMode,
    seasonType,
    setSeasonType,
    customNights,
    setCustomNights,
    startDateStr,
    setStartDateStr,
    endDateStr,
    setEndDateStr,
    sDate,
    eDate,
    nights,
    adults,
    setAdults,
    childrenCount,
    setChildrenCount,
    babiesCount,
    setBabiesCount,
    payingGuests,
    totalGuests,
    selectedCabinId,
    setSelectedCabinId,
    isHighSeason,
    isCabinAvailable,
    activeCabin,
    activeCabinIsAvailable,
    activeCabinExceedsCapacity,
    cabinTotalCost,
    grandTotal,
    deposit50,
    clientName,
    setClientName,
    reqClientPhone,
    setReqClientPhone,
    reqEmail,
    setReqEmail,
    reqNotes,
    setReqNotes,
    isSubmitting,
    submitError,
    requestSuccess,
    handleOpenRequestModal,
    handleConfirmRequest
  };
}
