'use strict';
const reportAssistant = (() => {
  const normalize = value => String(value).toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const contains = (text,value) => (' '+text+' ').includes(' '+value+' ');
  const has = (text,pattern) => pattern.test(text);
  const dimensions = ['completeness','validity','accuracy','timeliness','consistency','uniqueness'];
  function plan(question, context) {
    const q=normalize(question);
    if (!q || /\b(delete|drop|truncate|password|credentials|insert|execute sql|update the database|send|upload|export all)\b/.test(q)) return null;
    const previous=context.previous;
    if (previous?.action==='customDashboard'&&/\b(remove|hide)\b/.test(q)) {
      const removeAll=/\b(all|every)\s+(charts?|widgets?|sections?)\b/.test(q);
      const removed=previous.widgets.filter(widget=>
        [widget.title,widget.measure,widget.dimension].filter(Boolean).some(value=>contains(q,normalize(value))));
      if(removeAll)return {action:'clearDashboard'};
      if(removed.length){
        const widgets=previous.widgets.filter(widget=>!removed.includes(widget));
        return widgets.length?{action:'customDashboard',title:previous.title,widgets}:{action:'clearDashboard'};
      }
    }
    const customIntent=/\b(custom|customized|customised|build|create|generate|design|add|update|change)\b/.test(q) &&
      /\b(dashboard|report|visualization|visualisation|chart|section)\b/.test(q) ||
      /\b(show|hide)\b.*\b(sections?|widgets?)\b/.test(q);
    if (customIntent) {
      const measures=context.measures.filter(name=>contains(q,normalize(name))).sort((a,b)=>q.indexOf(normalize(a))-q.indexOf(normalize(b)));
      const fields=[...context.dimensions,...(context.dateFields||[])];
      const groups=[...new Set(fields)].filter(name=>contains(q,normalize(name))&&!measures.includes(name));
      const aggregation=/\b(average|mean)\b/.test(q)?'average':
        /\b(count|number of)\s+(records?|rows?)\b|\b(record|row) count\b/.test(q)?'count':'sum';
      const measure=measures[0]||(/\b(records?|rows?)\b/.test(q)?'count':null);
      if (!measure) return null;
      const chart=/\bdonut\b/.test(q)?'donut':/\b(column|columns)\b/.test(q)?'column':
        /\b(line|trend|over time|monthly)\b/.test(q)?'line':/\b(table|tabular)\b/.test(q)?'table':groups.length?'bar':'table';
      const dimension=chart==='line'?
        groups.find(group=>(context.dateFields||[]).includes(group))||context.dateFields?.[0]:groups[0];
      if (chart==='line'&&!(context.dateFields||[]).includes(dimension)) return null;
      if (['bar','column','donut'].includes(chart)&&!dimension) return null;
      const widgets=(measures.length?measures:[measure]).flatMap(metric=>
        (groups.length?groups:[dimension]).filter(Boolean).map(group=>({
          title:aggregation+' '+metric+(group?' by '+group:''),
          measure:metric,dimension:group,chart,aggregation
        }))).slice(0,6);
      if (!widgets.length) widgets.push({title:aggregation+' '+measure,measure,chart:'table',aggregation});
      const adding=/\b(add|include|append)\b/.test(q)&&previous?.action==='customDashboard';
      const result=adding?previous.widgets.concat(widgets):widgets;
      return {action:'customDashboard',title:previous?.title||'Custom report',
        widgets:result.filter((widget,index)=>result.findIndex(item=>
          item.measure===widget.measure&&item.dimension===widget.dimension&&item.chart===widget.chart&&
          item.aggregation===widget.aggregation)===index).slice(0,6)};
    }
    if (/\b(data quality|quality|rule failures|failed rules|duplicates|duplicate|missing fields|missing values)\b/.test(q) ||
        dimensions.some(name=>contains(q,name))) {
      const dimension=dimensions.find(name=>contains(q,name)) || (/\bduplicates?\b/.test(q)?'uniqueness':/\bmissing (fields|values)\b/.test(q)?'completeness':undefined);
      return {action:'quality',dimension};
    }
    if (/\b(explain|summarize|summary|describe|interpret|overview)\b/.test(q) &&
        !/\b(by|compare|trend|donut|bar|column)\b/.test(q)) return {action:'explain'};
    const measures=context.measures.filter(name=>contains(q,normalize(name))).sort((a,b)=>b.length-a.length);
    const fields=context.dimensions.filter(name=>contains(q,normalize(name))).sort((a,b)=>b.length-a.length);
    const measure=/\b(records?|row count|count of rows|volume)\b/.test(q)?'count':measures[0];
    const dimension=fields.find(name=>name!==measure);
    const ranking=/\b(maximum|highest|most|top|largest|best|lowest|least|smallest)\b/.test(q);
    if (ranking && measure && dimension) {
      const quarter=q.match(/\bquarter (?:ending|ended|through|to) (?:in )?(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\b/);
      const year=Number(q.match(/\b(?:19|20)\d{2}\b/)?.[0] || context.year || new Date().getFullYear());
      let months;
      if (quarter) {
        const end=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(quarter[1].slice(0,3));
        months=[2,1,0].map(offset=>new Date(Date.UTC(year,end-offset,1)).toISOString().slice(0,7));
      } else if (/\b(quarter|year|month|yesterday|today)\b/.test(q)) return null;
      const won=/\b(won|winning)\b/.test(q);
      const status=won?Object.keys(context.groups).find(field=>/^(stage|status|outcome)$/.test(normalize(field))&&context.groups[field].some(value=>/^(closed )?won$/.test(normalize(value)))):undefined;
      if (won && !status) return null;
      return {action:'rank',measure,dimension,months,status,lowest:/\b(lowest|least|smallest)\b/.test(q)};
    }
    const chart=/\bdonut\b/.test(q)?'donut':/\b(bar|bars)\b/.test(q)?'bar':/\b(columns?|column chart)\b/.test(q)?'column':
      /\b(line|trend|over time|monthly)\b/.test(q)?'line':/\b(table|tabular)\b/.test(q)?'table':undefined;
    const period=question.match(/\b(?:last|past|latest)\s+(\d+)\s+months?\b/i)?.[1];
    const months=[...new Set(question.match(/\b\d{4}-(?:0[1-9]|1[0-2])\b/g)||[])];
    const compare=/\b(compare|versus|vs|difference|declin\w*|contribut\w*)\b/.test(q);
    const groups=Object.entries(context.groups).map(([field,values])=>[field,values.filter(value=>normalize(value)&&contains(q,normalize(value)))])
      .filter(([,values])=>values.length>=2);
    if (compare && groups.length===1 && groups[0][1].length===2 && !months.length) {
      return {action:'compareGroups',measure,dimension:groups[0][0],groups:groups[0][1].slice().sort((a,b)=>q.indexOf(normalize(a))-q.indexOf(normalize(b)))};
    }
    if (compare && (months.length || /\b(months?|periods?|over time|declin\w*)\b/.test(q))) {
      if (months.length!==0 && months.length!==2) return null;
      return {action:'comparePeriods',measure,dimension,months};
    }
    if (compare || ranking || /\b(quarter|yesterday|today|this year|last year)\b/.test(q)) return null;
    if (chart || dimension || period || (measure && /\b(show|total|sum|how many|count|what)\b/.test(q))) return {action:'report',measure,dimension,chart,period:period?Number(period):undefined};
    return null;
  }

  function validate(plan, context) {
    if (!plan || !['explain','report','quality','compareGroups','comparePeriods','rank','customDashboard','clearDashboard'].includes(plan.action)) return null;
    if (plan.action==='clearDashboard') return Object.keys(plan).length===1?{action:'clearDashboard'}:null;
    if (plan.action==='customDashboard') {
      const fields=[...context.dimensions,...(context.dateFields||[])];
      if (Object.keys(plan).some(key=>!['action','title','widgets'].includes(key)) ||
          typeof plan.title!=='string' || !plan.title.trim() || plan.title.length>100 ||
          !Array.isArray(plan.widgets) || plan.widgets.length<1 || plan.widgets.length>6) return null;
      const widgets=[];
      for (const widget of plan.widgets) {
        if (!widget || typeof widget!=='object' ||
            Object.keys(widget).some(key=>!['title','measure','dimension','chart','aggregation'].includes(key)) ||
            typeof widget.title!=='string' || !widget.title.trim() || widget.title.length>100 ||
            !(widget.measure==='count'||context.measures.includes(widget.measure)) ||
            (widget.dimension!==undefined&&!fields.includes(widget.dimension)) ||
            !['line','column','bar','donut','table'].includes(widget.chart) ||
            !['sum','average','count'].includes(widget.aggregation) ||
            (widget.measure==='count'&&widget.aggregation!=='count') ||
            (['bar','column','donut'].includes(widget.chart)&&!widget.dimension) ||
            (widget.chart==='line'&&!(context.dateFields||[]).includes(widget.dimension))) return null;
        widgets.push({...widget});
      }
      return {action:'customDashboard',title:plan.title.trim(),widgets};
    }
    const {action,measure,dimension,chart,period,months,groups}=plan;
    if (measure!==undefined && measure!=='count' && !context.measures.includes(measure)) return null;
    if (action!=='quality' && dimension!==undefined && !context.dimensions.includes(dimension)) return null;
    if (action==='quality' && dimension!==undefined && !dimensions.includes(dimension)) return null;
    if (chart!==undefined && !['line','column','bar','donut','table'].includes(chart)) return null;
    if (period!==undefined && (!Number.isInteger(period)||period<1||period>120)) return null;
    if (action==='compareGroups' && (!dimension || !Array.isArray(groups) || groups.length!==2 ||
        groups[0]===groups[1] || !groups.every(value=>context.groups[dimension]?.includes(value)))) return null;
    if (action==='comparePeriods' && (!Array.isArray(months) || ![0,2].includes(months.length) ||
        (months.length===2 && months[0]===months[1]) || !months.every(value=>context.months.includes(value)))) return null;
    if (action==='rank' && (!dimension || !measure ||
        (months!==undefined && (!Array.isArray(months)||months.length!==3||!months.every(month=>context.months.includes(month)))) ||
        (plan.status!==undefined && !context.groups[plan.status]?.some(value=>/^(closed )?won$/.test(normalize(value)))))) return null;
    return {action,measure,dimension,chart,period,months,groups,status:plan.status,lowest:plan.lowest===true};
  }
  function execute(plan, context, rows, columns, current) {
    if(plan.action==='clearDashboard')return plan;
    if (plan.action==='customDashboard') {
      return {...plan,widgets:plan.widgets.map(widget=>{
        const measureIndex=widget.measure==='count'?-1:columns.indexOf(widget.measure);
        const dimensionIndex=widget.dimension===undefined?-1:columns.indexOf(widget.dimension);
        const dateDimension=dimensionIndex>=0&&(context.dateFields||[]).includes(widget.dimension);
        const groups=new Map();
        for (const row of rows) {
          const value=widget.aggregation==='count'?1:measureIndex>=0&&current.numeric(row[measureIndex])?Number(row[measureIndex]):null;
          if (value===null) continue;
          const key=dimensionIndex<0?'(All records)':dateDimension?
            current.month(row[dimensionIndex])||'(Missing)':String(row[dimensionIndex]??'').trim()||'(Missing)';
          if (!groups.has(key)) groups.set(key,{sum:0,count:0});
          const item=groups.get(key);
          item.sum+=value;
          item.count++;
        }
        const all=[...groups].map(([label,item])=>({
          label,value:widget.aggregation==='average'?item.sum/item.count:item.sum,
          match:row=>{
            const value=widget.aggregation==='count'?1:measureIndex>=0&&current.numeric(row[measureIndex])?Number(row[measureIndex]):null;
            if(value===null)return false;
            if(dimensionIndex<0)return true;
            const key=dateDimension?current.month(row[dimensionIndex])||'(Missing)':String(row[dimensionIndex]??'').trim()||'(Missing)';
            return key===label;
          }
        })).sort(widget.chart==='line'?(a,b)=>a.label.localeCompare(b.label):(a,b)=>b.value-a.value);
        const entries=all.slice(0,25);
        return {...widget,entries,totalGroups:all.length,truncated:all.length>entries.length};
      })};
    }
    const next={measure:plan.measure==='count'?-1:plan.measure===undefined?current.measure:columns.indexOf(plan.measure),
      dimension:plan.dimension===undefined?current.dimension:columns.indexOf(plan.dimension)};
    if (plan.action==='quality' || plan.action==='explain') return {...next,action:plan.action,dimensionName:plan.dimension};
    const value=row=>next.measure<0?1:current.numeric(row[next.measure])?Number(row[next.measure]):0;
    const sum=items=>items.reduce((total,row)=>total+value(row),0);
    const label=next.measure<0?'Records':columns[next.measure];
    const result={...next,action:plan.action,chart:plan.chart,period:plan.period,label};
    if (plan.action==='rank') {
      const status=columns.indexOf(plan.status);
      const match=row=>(!plan.months||plan.months.includes(current.month(row[current.dateField]))) &&
        (status<0||/^(closed )?won$/.test(normalize(row[status]))) && String(row[next.dimension]??'').trim()!=='' &&
        (next.measure<0||current.numeric(row[next.measure]));
      const totals=new Map();
      for(const row of rows.filter(match)) {
        const key=String(row[next.dimension]);
        totals.set(key,(totals.get(key)??0)+value(row));
      }
      const order=plan.lowest?1:-1;
      const ranked=[...totals].sort((a,b)=>order*(a[1]-b[1]));
      if (!ranked.length) return null;
      return {...result,match,months:plan.months,status:plan.status,lowest:plan.lowest,
        leaders:ranked.filter(item=>item[1]===ranked[0][1])};
    }
    if (plan.action==='compareGroups') {
      result.groups=plan.groups;
      result.entries=plan.groups.map(group=>[group,sum(rows.filter(row=>String(row[next.dimension])===group))]);
    } else if (plan.action==='comparePeriods') {
      const selected=(plan.months.length?plan.months:context.months.slice(-2)).slice().sort();
      if (selected.length!==2) return null;
      const monthRows=selected.map(month=>rows.filter(row=>current.month(row[current.dateField])===month));
      result.months=selected;
      result.entries=selected.map((month,index)=>[month,sum(monthRows[index])]);
      if(next.dimension>=0) {
        const totals=new Map();
        monthRows.forEach((items,index)=>items.forEach(row=>{
          const key=String(row[next.dimension]??'(Missing)');
          totals.set(key,(totals.get(key)||0)+(index===0?-1:1)*value(row));
        }));
        result.contributor=[...totals].sort((a,b)=>result.entries[1][1]<result.entries[0][1]?a[1]-b[1]:b[1]-a[1])[0];
      }
    } else {
      if (['line','column'].includes(plan.chart) && !context.months.length) return null;
      if (['bar','donut'].includes(plan.chart) && next.dimension<0) return null;
      const selected=plan.period?new Set(context.months.slice(-plan.period)):null;
      if (selected && !selected.size) return null;
      const scoped=selected?rows.filter(row=>selected.has(current.month(row[current.dateField]))):rows;
      result.total=sum(scoped);
      result.count=scoped.length;
    }
    return result;
  }
  return {plan,validate,execute};
})();
