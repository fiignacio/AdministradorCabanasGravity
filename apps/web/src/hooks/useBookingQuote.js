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
 * Manages public availability checks, night-by-night pricing, vehicle add-on,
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
    cars,
    prices,
    seasonConfig,
    discountConfig,
    occupiedCabinSlots,
    occupiedCarSlots,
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
  const [selectedCarId, setSelectedCarId] = useState('none');
  const [carRentalMode, setCarRentalMode] = useState('stay');
  const [carStartDateStr, setCarStartDateStr] = useState(today);
  const [carEndDateStr, setCarEndDateStr] = useState(twoDaysLater);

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

  const carSDate = carRentalMode === 'stay' ? sDate : parseISO(carStartDateStr);
  const carEDate = carRentalMode === 'stay' ? eDate : parseISO(carEndDateStr);
  const carEffectiveStartStr = carRentalMode === 'stay' ? startDateStr : carStartDateStr;
  const carEffectiveEndStr = carRentalMode === 'stay' ? endDateStr : carEndDateStr;
  const carDays =
    dateMode === 'season' ? nights : Math.max(1, differenceInDays(carEDate, carSDate) || 1);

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

  const isCarAvailable = useCallback(
    (carId, cStart = carEffectiveStartStr, cEnd = carEffectiveEndStr) => {
      if (carId === 'none') return true;
      return !occupiedCarSlots.some(
        (slot) =>
          String(slot.resourceId) === String(carId) &&
          slot.startDate < cEnd &&
          slot.endDate > cStart
      );
    },
    [occupiedCarSlots, carEffectiveStartStr, carEffectiveEndStr]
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

  const activeCar = useMemo(
    () => cars.find((c) => String(c.id) === String(selectedCarId)) || null,
    [selectedCarId, cars]
  );

  const activeCarIsAvailable = activeCar
    ? isCarAvailable(activeCar.id, carEffectiveStartStr, carEffectiveEndStr)
    : true;

  const carTotalCost = useMemo(() => {
    if (!activeCar) return 0;
    const rate =
      activeCar.promoThresholdDays > 0 &&
      carDays >= activeCar.promoThresholdDays &&
      activeCar.promoDailyRate > 0
        ? activeCar.promoDailyRate
        : activeCar.dailyRate;
    return rate * carDays;
  }, [activeCar, carDays]);

  const grandTotal = cabinTotalCost + carTotalCost;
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
    if (
      activeCar &&
      selectedCarId !== 'none' &&
      (!carEffectiveStartStr ||
        !carEffectiveEndStr ||
        carEffectiveStartStr < today ||
        carEffectiveEndStr <= carEffectiveStartStr)
    ) {
      return 'Las fechas del vehículo deben ser vigentes y con devolución posterior al retiro.';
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
      const summaryNotif = `SOLICITUD PENDIENTE: ${clientName.trim()} solicita ${activeCabin ? activeCabin.name : 'Alojamiento'} (${nights} noches, ${totalGuests} pax)${activeCar ? ` + ${activeCar.name}` : ''} por $${grandTotal.toLocaleString('es-CL')}.`;

      const result = await submitBookingRequest({
        cabinId: activeCabin ? String(activeCabin.id) : null,
        clientName: clientName.trim(),
        clientPhone: reqClientPhone.trim(),
        startDate: startDateStr,
        endDate: endDateStr,
        adults: Number(adults),
        childrenCount: Number(childrenCount),
        babiesCount: Number(babiesCount),
        totalCost: grandTotal,
        depositAmount: deposit50,
        notes: `Solicitud Web Pública | Email: ${reqEmail || 'N/I'} | Notas: ${reqNotes || 'Sin notas'}`,
        carId: activeCar && selectedCarId !== 'none' ? String(activeCar.id) : null,
        carStartDate: carEffectiveStartStr,
        carEndDate: carEffectiveEndStr,
        carTotalCost,
        carDepositAmount: Math.round(carTotalCost * 0.5),
        notificationTitle: 'Nueva Solicitud de Reserva Web',
        notificationMessage: summaryNotif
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
        cabinName: activeCabin ? activeCabin.name : 'Alojamiento',
        startDate: format(sDate, 'dd/MM/yyyy'),
        endDate: format(eDate, 'dd/MM/yyyy'),
        nights,
        adults,
        childrenCount,
        babiesCount,
        carName: activeCar ? activeCar.name : null,
        carDays,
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
    cars,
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
    selectedCarId,
    setSelectedCarId,
    carRentalMode,
    setCarRentalMode,
    carStartDateStr,
    setCarStartDateStr,
    carEndDateStr,
    setCarEndDateStr,
    carSDate,
    carEffectiveStartStr,
    carEffectiveEndStr,
    carDays,
    isHighSeason,
    isCabinAvailable,
    isCarAvailable,
    activeCabin,
    activeCabinIsAvailable,
    activeCabinExceedsCapacity,
    cabinTotalCost,
    activeCar,
    activeCarIsAvailable,
    carTotalCost,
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
