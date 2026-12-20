<?php
declare(strict_types=1);

function rentalDays(DateTimeImmutable $pickup, DateTimeImmutable $return): int
{
    if ($return <= $pickup) throw new DomainException('Giờ trả xe phải sau giờ nhận xe.');
    return max(1, (int)$pickup->setTime(0,0)->diff($return->setTime(0,0))->days);
}

function promotionDiscount(array $promo, int $subtotal, int $days, DateTimeImmutable $now): int
{
    $expires=DateTimeImmutable::createFromFormat('!d/m/Y',(string)($promo['validUntil']??''),$now->getTimezone());
    if (!$expires || $expires->format('d/m/Y')!==($promo['validUntil']??'') || $expires->modify('+1 day')<=$now || ($promo['active']??true)===false || $days<($promo['minDays']??1)) throw new DomainException('Mã giảm giá không hợp lệ hoặc hết hạn.');
    $percent=(int)($promo['discountPercent']??0);
    $fixed=(int)($promo['discountFixed']??0);
    $cap=(int)($promo['maxDiscount']??0);
    if($subtotal<0 || $days<1 || $percent<0 || $percent>100 || $fixed<0 || $cap<0 || ($percent>0 && $fixed>0)) throw new DomainException('Thông số mã giảm giá không hợp lệ.');
    $discount=$percent>0?(int)round($subtotal*$percent/100):$fixed;
    return min($subtotal,$discount,$cap>0?$cap:$subtotal);
}

function rentalAmounts(int $price, int $days, int $delivery, int $insurance, int $discount): array
{
    if($price<1 || $days<1 || min($delivery,$insurance,$discount)<0) throw new DomainException('Các khoản tiền thuê không hợp lệ.');
    $subtotal=$price*$days;
    $discount=min($discount,$subtotal);
    $total=$subtotal+$delivery+$insurance-$discount;
    return ['subtotal'=>$subtotal,'discountAmount'=>$discount,'totalAmount'=>$total,'depositAmount'=>(int)round($total*0.3)];
}

function refundBreakdown(int $deposit, int $balance, int $secondsBeforePickup): array
{
    if(min($deposit,$balance)<0) throw new DomainException('Số tiền đã thu không hợp lệ.');
    $rate=$secondsBeforePickup>=7*86400?100:($secondsBeforePickup>=48*3600?70:0);
    $depositRefund=(int)round($deposit*$rate/100);
    return ['depositRefund'=>$depositRefund,'balanceRefund'=>$balance,'refundAmount'=>$depositRefund+$balance,'retainedAmount'=>$deposit-$depositRefund];
}

function quoteMatches(array $quote, array $accepted): bool
{
    foreach(['totalAmount','depositAmount'] as $field) if(!array_key_exists($field,$accepted)) return false;
    foreach(['pricePerDay','days','deliveryFee','insuranceFee','discountAmount','totalAmount','depositAmount'] as $field) {
        if(array_key_exists($field,$accepted) && filter_var($accepted[$field],FILTER_VALIDATE_INT)!==$quote[$field]) return false;
    }
    return true;
}

function rentalTransitionError(string $operation, array $booking, string $deliveryStatus): ?string
{
    $required=['confirm'=>'pending','start'=>'confirmed','complete'=>'ongoing'];
    if(!isset($required[$operation]) || ($booking['status']??'')!==$required[$operation]) return 'Chuyển trạng thái không hợp lệ.';
    if($operation==='start' && ($booking['deliveryMode']??'pickup')==='delivery' && $deliveryStatus!=='delivered') return 'Cần xác nhận đã giao xe trước khi bàn giao chuyến giao tận nơi.';
    if($operation==='complete') {
        if(empty($booking['balancePaid'])) return 'Cần ghi nhận khoản thanh toán còn lại trước khi hoàn tất chuyến.';
        if(empty($booking['receivedAt'])) return 'Khách cần xác nhận đã nhận xe trước khi hoàn tất chuyến.';
        if(($booking['deliveryMode']??'pickup')==='delivery' && $deliveryStatus!=='delivered') return 'Trạng thái giao xe chưa hoàn tất.';
    }
    return null;
}

function verificationError(array $profile, bool $identityPhoto, bool $licensePhoto): ?string
{
    if(trim((string)($profile['cccd']??''))==='' || trim((string)($profile['licenseNumber']??''))==='') return 'Hồ sơ cần số CCCD và GPLX trước khi xác minh.';
    if(!$identityPhoto || !$licensePhoto) return 'Hồ sơ cần ảnh CCCD và GPLX trước khi xác minh.';
    return null;
}

function holdIsActive(int $expiresAt, int $now): bool
{
    return $expiresAt > $now;
}
