(function (root) {
  'use strict';
  const dayMs = 86400000;

  function validDate(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return false;
    const time = Date.parse(date + 'T00:00:00Z');
    return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === date;
  }

  function shift(date, days) {
    return new Date(Date.parse(date + 'T00:00:00Z') + days * dayMs).toISOString().slice(0, 10);
  }

  function estimate({month,today,rate,basis,hireDate,minutes,previousMinutes,carryMinutes,paidWeekEnds=[]}) {
    const first = month+'-01';
    const last = shift(shift(first,32).slice(0,7)+'-01',-1);
    const hasRate = Number.isFinite(rate) && rate>0;
    const totalMinutes = minutes.reduce((total,value)=>total+value,0);
    const basic = hasRate?Math.round(totalMinutes*rate/60):null;
    const byHire = basis==='hire';
    const message = byHire&&!validDate(hireDate)?'입사일을 등록하면 주휴수당을 계산할 수 있습니다.':
      byHire&&hireDate>last?'입사 전 기간입니다.':'';
    if(message)return {basic,weekly:null,total:null,rows:[],message};

    const firstWorkDay = byHire&&hireDate>first?hireDate:first;
    const day = new Date(firstWorkDay+'T00:00:00Z');
    const offset = byHire?((day-Date.parse(hireDate+'T00:00:00Z'))/dayMs)%7:
      basis==='anchor'&&validDate(hireDate)?(day.getUTCDay()-new Date(hireDate+'T00:00:00Z').getUTCDay()+7)%7:day.getUTCDay();
    const carryIsKnown = Number.isInteger(carryMinutes)&&carryMinutes>=0&&carryMinutes<=8640;
    const rows = [];
    let closedPay = 0;
    for(let start=shift(firstWorkDay,-offset);start<=last;start=shift(start,7)){
      const end = shift(start,6);
      let work = 0, complete = true, amount = null;
      for(let i=0;i<7;i++){
        const date=shift(start,i), index=Number(date.slice(8))-1;
        if(date.startsWith(month))work+=minutes[index]||0;
        else if(date<first){
          if(carryIsKnown){if(i===0)work+=carryMinutes}
          else if(previousMinutes)work+=previousMinutes[index]||0;
          else complete=false;
        }
      }
      const paid=paidWeekEnds.includes(end);
      const included=!paid&&end<=last&&end<today&&complete&&hasRate;
      let status;
      if(paid)status='이전 급여에 반영';
      else if(end>last)status='다음 달 주휴 검토';
      else if(!complete)status='전월 근무시간 확인 필요';
      else if(!hasRate)status='시급 미등록';
      else if(end>=today)status='주차 마감 전 · 합계 반영 대기';
      else if(work<900)status='입력 15시간 미만';
      else status='조건 충족 시 예상';
      if(!paid&&end<=last&&complete&&hasRate){
        const unrounded=work>=900?Math.min(480,work/5)*rate/60:0;
        if(included){
          amount=Math.round(closedPay+unrounded)-Math.round(closedPay);
          closedPay+=unrounded;
        }else amount=work?Math.round(unrounded):null;
      }
      rows.push({start,end,minutes:work,status,amount,included});
    }
    const weekly=hasRate?Math.round(closedPay):null;
    return {basic,weekly,total:basic==null?null:basic+weekly,rows,message:''};
  }

  root.petstationStaffPayEstimate = estimate;
})(globalThis);
