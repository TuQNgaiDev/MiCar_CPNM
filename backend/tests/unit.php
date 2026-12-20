<?php
declare(strict_types=1);
require __DIR__.'/../app/rules.php';
$passed=0;$failed=0;
function test(string $id, callable $body): void {
    global $passed,$failed;
    try{$body();$passed++;echo "PASS $id\n";}catch(Throwable $error){$failed++;echo "FAIL $id — ".$error->getMessage()."\n";}
}
function same(mixed $actual,mixed $expected): void {if($actual!==$expected)throw new RuntimeException('Expected '.json_encode($expected).' got '.json_encode($actual));}
function rejects(callable $body): void {try{$body();}catch(DomainException $error){return;}throw new RuntimeException('Expected business-rule rejection.');}
$tz=new DateTimeZone('Asia/Ho_Chi_Minh');
$at=fn(string $value)=>new DateTimeImmutable($value,$tz);
test('UT-PRICE-01 two calendar days',fn()=>same(rentalDays($at('2027-01-01 08:00'),$at('2027-01-03 20:00')),2));
test('UT-PRICE-02 same day minimum one',fn()=>same(rentalDays($at('2027-01-01 08:00'),$at('2027-01-01 20:00')),1));
test('UT-PRICE-03 reject equal times',fn()=>rejects(fn()=>rentalDays($at('2027-01-01'),$at('2027-01-01'))));
test('UT-PRICE-04 reject reverse dates',fn()=>rejects(fn()=>rentalDays($at('2027-01-02'),$at('2027-01-01'))));
test('UT-PRICE-05 subtotal',fn()=>same(rentalAmounts(680000,2,0,0,0)['totalAmount'],1360000));
test('UT-PRICE-06 delivery insurance discount',fn()=>same(rentalAmounts(680000,2,80000,130000,100000)['totalAmount'],1470000));
test('UT-PRICE-07 deposit thirty percent',fn()=>same(rentalAmounts(680000,2,0,0,0)['depositAmount'],408000));
test('UT-PRICE-08 integer rounding',fn()=>same(rentalAmounts(1,2,0,0,0)['depositAmount'],1));
test('UT-PRICE-09 discount cannot exceed rental subtotal',fn()=>same(rentalAmounts(100,1,20,0,500)['totalAmount'],20));
test('UT-PRICE-10 reject negative fee',fn()=>rejects(fn()=>rentalAmounts(100,1,-1,0,0)));
test('UT-PRICE-11 reject zero rental days',fn()=>rejects(fn()=>rentalAmounts(100,0,0,0,0)));
$promo=['validUntil'=>'31/12/2027','discountPercent'=>10,'maxDiscount'=>100000,'minDays'=>2];
test('UT-PROMO-01 cap',fn()=>same(promotionDiscount($promo,1360000,2,$at('2027-01-01')),100000));
test('UT-PROMO-02 zero means unlimited cap',fn()=>same(promotionDiscount(array_merge($promo,['maxDiscount'=>0]),1360000,2,$at('2027-01-01')),136000));
test('UT-PROMO-03 fixed amount clamped to subtotal',fn()=>same(promotionDiscount(['validUntil'=>'31/12/2027','discountFixed'=>100000],50000,1,$at('2027-01-01')),50000));
test('UT-PROMO-04 minimum days boundary',fn()=>rejects(fn()=>promotionDiscount($promo,1360000,1,$at('2027-01-01'))));
test('UT-PROMO-05 final valid second',fn()=>same(promotionDiscount($promo,1360000,2,$at('2027-12-31 23:59:59')),100000));
test('UT-PROMO-06 first expired second',fn()=>rejects(fn()=>promotionDiscount($promo,1360000,2,$at('2028-01-01 00:00:00'))));
test('UT-PROMO-07 disabled',fn()=>rejects(fn()=>promotionDiscount(array_merge($promo,['active'=>false]),1360000,2,$at('2027-01-01'))));
test('UT-PROMO-08 conflicting types',fn()=>rejects(fn()=>promotionDiscount(array_merge($promo,['discountFixed'=>1]),1360000,2,$at('2027-01-01'))));
test('UT-PROMO-09 invalid calendar date',fn()=>rejects(fn()=>promotionDiscount(array_merge($promo,['validUntil'=>'31/02/2027']),1360000,2,$at('2027-01-01'))));
foreach([[604801,408000],[604800,408000],[604799,285600],[172801,285600],[172800,285600],[172799,0],[0,0],[-1,0]] as [$seconds,$expected]) test('UT-REFUND-'.$seconds,fn()=>same(refundBreakdown(408000,0,$seconds)['refundAmount'],$expected));
test('UT-REFUND-full-paid-before-seven-days',fn()=>same(refundBreakdown(408000,952000,604800)['refundAmount'],1360000));
test('UT-REFUND-full-paid-under-48h',fn()=>same(refundBreakdown(408000,952000,172799)['refundAmount'],952000));
test('UT-REFUND-retained-deposit',fn()=>same(refundBreakdown(408000,952000,172800)['retainedAmount'],122400));
test('UT-REFUND-unpaid',fn()=>same(refundBreakdown(0,0,604800)['refundAmount'],0));
test('UT-REFUND-invalid-negative',fn()=>rejects(fn()=>refundBreakdown(-1,0,604800)));
$quote=['pricePerDay'=>680000,'days'=>2,'deliveryFee'=>0,'insuranceFee'=>0,'discountAmount'=>0,'totalAmount'=>1360000,'depositAmount'=>408000];
test('UT-QUOTE-01 same accepted quote',fn()=>same(quoteMatches($quote,$quote),true));
test('UT-QUOTE-02 changed amount requires consent',fn()=>same(quoteMatches($quote,array_merge($quote,['totalAmount'=>1560000])),false));
test('UT-QUOTE-03 missing consent',fn()=>same(quoteMatches($quote,[]),false));
test('UT-QUOTE-04 wrong deposit',fn()=>same(quoteMatches($quote,array_merge($quote,['depositAmount'=>1])),false));
test('UT-QUOTE-05 decimal amount rejected',fn()=>same(quoteMatches($quote,array_merge($quote,['totalAmount'=>1360000.5])),false));
$ongoing=['status'=>'ongoing','deliveryMode'=>'delivery','balancePaid'=>true,'receivedAt'=>'2027-01-01'];
test('UT-STATE-01 normal completion',fn()=>same(rentalTransitionError('complete',$ongoing,'delivered'),null));
test('UT-STATE-02 missing receipt',fn()=>same(rentalTransitionError('complete',array_merge($ongoing,['receivedAt'=>null]),'delivered')!==null,true));
test('UT-STATE-03 incomplete payment',fn()=>same(rentalTransitionError('complete',array_merge($ongoing,['balancePaid'=>false]),'delivered')!==null,true));
test('UT-STATE-04 incomplete delivery',fn()=>same(rentalTransitionError('complete',$ongoing,'waiting')!==null,true));
test('UT-STATE-05 handover before delivery',fn()=>same(rentalTransitionError('start',['status'=>'confirmed','deliveryMode'=>'delivery'],'waiting')!==null,true));
test('UT-STATE-06 pickup handover',fn()=>same(rentalTransitionError('start',['status'=>'confirmed','deliveryMode'=>'pickup'],'waiting'),null));
test('UT-STATE-07 wrong source state',fn()=>same(rentalTransitionError('complete',array_merge($ongoing,['status'=>'pending']),'delivered')!==null,true));
test('UT-STATE-08 unknown transition',fn()=>same(rentalTransitionError('unknown',$ongoing,'delivered')!==null,true));
test('UT-VERIFY-01 missing identity numbers',fn()=>same(verificationError([],true,true)!==null,true));
test('UT-VERIFY-02 missing photo',fn()=>same(verificationError(['cccd'=>'123','licenseNumber'=>'456'],true,false)!==null,true));
test('UT-VERIFY-03 complete manual review inputs',fn()=>same(verificationError(['cccd'=>'123','licenseNumber'=>'456'],true,true),null));
test('UT-HOLD-01 14m59s active',fn()=>same(holdIsActive($at('2027-01-01 08:15:00')->getTimestamp(),$at('2027-01-01 08:14:59')->getTimestamp()),true));
test('UT-HOLD-02 exactly fifteen minutes expired',fn()=>same(holdIsActive($at('2027-01-01 08:15:00')->getTimestamp(),$at('2027-01-01 08:15:00')->getTimestamp()),false));
test('UT-HOLD-03 15m01s expired',fn()=>same(holdIsActive($at('2027-01-01 08:15:00')->getTimestamp(),$at('2027-01-01 08:15:01')->getTimestamp()),false));
echo "RESULT passed=$passed failed=$failed\n";
exit($failed?1:0);
