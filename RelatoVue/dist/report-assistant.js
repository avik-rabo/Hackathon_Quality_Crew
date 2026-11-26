'use strict';
const reportAssistant = (() => {
  const normalize = value => String(value).toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const contains = (text,value) => (' '+text+' ').includes(' '+value+' ');
  const has = (text,pattern) => pattern.test(text);
  const dimensions = ['completeness','validity','accuracy','timeliness','consistency','uniqueness'];
  const outcomeGroupId = group=>JSON.stringify([group.label,group.party,group.population,group.ruleKey]);
  function outcomeSuggestions(cap) {
    if (!cap?.mapped) return [];
    if (!cap.hasOutcomes) return ['Show outcome summary'];
    const scoredPopulations=cap.groups.population.filter(group=>group.hasScores);
    return [
      'Show outcome summary',
      'Which rules have the largest invalid counts?',
      ...(cap.hasScores?['Show top five lowest scoring rules']:[]),
      ...(cap.hasAssessed && cap.groups.population.length?['Which population has the highest failure rate?']:[]),
      ...(cap.groups.party.length?['Which domain has the most failed rules?']:[]),
      ...(scoredPopulations.length>=2?[
        'Compare populations '+scoredPopulations[0].label+' versus '+scoredPopulations[1].label+' by average score'
      ]:[]),
      ...(cap.dates.length>=2?['Show failed rules trend by reporting date']:[]),
      ...(cap.scoreDates.length>=2?[
        'Show average score trend by reporting date',
        'Compare average scores between the latest two reporting dates',
        'Which rules deteriorated most between the latest two reporting dates?'
      ]:[])
    ];
  }
  function outcomeLimit(question, q, entity) {
    const words=['one','two','three','four','five','six','seven','eight','nine','ten',
      'eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
    const tens=['twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
    const match=q.match(/\b(?:top|bottom|lowest|highest|worst|best)\s+([a-z]+)(?:\s+([a-z]+))?\b/);
    const word=match?.[1], next=match?.[2];
    const numeric=question.match(/\b(?:top|bottom|lowest|highest|worst|best)\s+([+-]?\d+(?:\.\d+)?)\b/i)?.[1];
    if (numeric!==undefined) return Number(numeric);
    if (/\bhundred(?: and)? (?:one|two|three|four|five|six|seven|eight|nine|ten|\d+)\b/.test(q)) return 101;
    if (word==='hundred' || word==='one' && next==='hundred') return 100;
    if (tens.includes(word)) return (tens.indexOf(word)+2)*10+(words.slice(0,9).includes(next)?words.indexOf(next)+1:0);
    if (words.includes(word)) return words.indexOf(word)+1;
    if (['zero','thousand','million'].includes(word)) return 0;
    const singular={population:/\b(population|segment)\b/,party:/\b(domain|party type)\b/,rule:/\brule\b/}[entity];
    const plural={population:/\b(populations|segments)\b/,party:/\b(domains|party types)\b/,rule:/\brules\b/}[entity];
    return singular?.test(q) && !plural.test(q)?1:5;
  }
  const outcomeHelp = message=>({action:'outcomeHelp',message});
  function outcomePlan(question,q,cap) {
    const pending=cap.pending;
    if (pending) {
      const answer=q.replace(/^(?:use|i mean|use the|i mean the)\s+/,'');
      const choice=pending.choices.find((item,index)=>answer===normalize(item.label)||q===String(index+1) ||
        item.plan.metric==='ruleRate' && /^(?:the )?(?:failed rules|rule failures|rule failure rate|rule failure proportion)$/.test(answer) ||
        item.plan.metric==='invalidRate' && /^(?:the )?(?:record failure rate|invalid record rate|invalid rate|worst outcome invalid rate)$/.test(answer));
      if (choice) return choice.plan;
    }
    const compare=/\b(compare|versus|vs|difference)\b/.test(q);
    const changes=/\b(deteriorat\w*|improv\w*|declin\w*)\b/.test(q);
    const trend=/\b(trends?|over time)\b|\bby (?:reporting )?date\b/.test(q);
    const rank=/\b(top|bottom|lowest|least|fewest|smallest|worst|highest|most|greatest|largest|best|minimum|maximum)\b/.test(q);
    const summary=/\b(summary|overview|summarize|summarise|how many|number of|count)\b/.test(q);
    const score=/\b(score|scores|scoring)\b/.test(q) || cap.score && contains(q,normalize(cap.score));
    const population=/\b(populations?|segments?)\b/.test(q);
    const party=/\b(domains?|party types?)\b/.test(q);
    const rules=/\brules?\b/.test(q) || cap.rule && contains(q,normalize(cap.rule));
    const outcomes=/\b(outcomes?|results?)\b/.test(q);
    const failed=/\b(failed|failing|failures?)\b/.test(q);
    const rate=/\b(rate|proportion|percentage|percent)\b/.test(q);
    let metric=rate && /\b(rule failure|failed rule|failing rule)\b/.test(q)?'ruleRate':
      rate && /\b(invalid|record|records)\b/.test(q)?'invalidRate':rate && failed?'failureRate':
      score || changes?'score':outcomes && (failed || /\b(invalid|invalids)\b/.test(q))?'failedOutcomes':
      /\b(invalid|invalids)\b/.test(q)?'invalidCount':failed?'failedRules':outcomes?'outcomes':
      /\bassessed\b/.test(q)?'assessedRules':rules?'rules':null;
    if (!metric && !summary) return undefined;
    if (!rank && !compare && !trend && !changes && !summary) return undefined;
    if (!cap.mapped) return outcomeHelp('Map the rule name and count columns first.');
    if (/\b(weighted|median|sum|total invalid|unique impacted|distinct impacted|quarter|months?|years?|yesterday|today|only|excluding|except|where)\b/.test(q))
      return outcomeHelp('That scope or aggregation is not supported. Use dashboard filters, supplied score averages, or two explicit ISO reporting dates; counts across rules are not distinct impacted records.');
    const dates=[...new Set(question.match(/\b\d{4}-\d{2}-\d{2}\b/g)||[])];
    const dateComparison=changes || compare && (dates.length || /\b(dates?|periods?|latest|last)\b/.test(q));
    if (dateComparison && (population || party))
      return outcomeHelp('Apply population or domain restrictions with the dashboard filters before comparing reporting dates.');
    if ((/\b\d{4}\b/.test(q) || /\b(latest|last|recent|since|before|after|during)\b/.test(q)) && !dateComparison)
      return outcomeHelp('Set date restrictions with the dashboard filters, or compare two explicit ISO reporting dates.');
    let entity=party?'party':population?'population':rules?'rule':'all';
    if (rank && rules && (population || party) && /\bby (?:data )?(?:population|domain)/.test(q))
      return outcomeHelp('For rule rankings within a population or domain, select that dashboard filter first. Nested rankings are not supported.');
    const selectors=[];
    if (compare && !dateComparison) {
      const entities=entity==='all'?['population','party']:[entity];
      const candidates=entities.map(key=>({key,groups:cap.groups[key]||[]}))
        .map(({key,groups})=>({key,groups:groups.filter(group=>contains(q,normalize(group.label))||contains(q,normalize(group.name)))}))
        .filter(item=>item.groups.length);
      if (candidates.length!==1) return outcomeHelp('Name two populations or two domains to compare, including domain names when population names are ambiguous.');
      entity=candidates[0].key;
      const groups=candidates[0].groups;
      const exactGroups=groups.filter(group=>contains(q,normalize(group.label)));
      const names=[...new Set(groups.map(group=>group.name))].sort((a,b)=>q.indexOf(normalize(a))-q.indexOf(normalize(b)));
      if (exactGroups.length===2) {
        exactGroups.sort((a,b)=>q.indexOf(normalize(a.label))-q.indexOf(normalize(b.label)));
        selectors.push(...exactGroups.map(group=>[group.id]));
      } else if (names.length!==2) return outcomeHelp('Name exactly two populations or domains. Use the complete name and domain to distinguish identical population names.');
      else for (const name of names) {
        const matches=groups.filter(group=>group.name===name);
        const exact=matches.filter(group=>contains(q,normalize(group.label)));
        selectors.push((exact.length?exact:matches).map(group=>group.id));
      }
    } else if (/\b(for|in|on)\b/.test(q) && !dateComparison)
      return outcomeHelp('Apply population, domain, date or score restrictions with the dashboard filters before asking this question.');
    if (summary && !rank && !compare && !trend && !changes && !population && !party) entity='all';
    if (entity==='population' && !cap.groups.population.length || entity==='party' && !cap.groups.party.length)
      return outcomeHelp('This source has no usable '+(entity==='party'?'domain':'population')+' names. Try a rule-based question.');
    if (metric==='score' && !cap.hasScores)
      return outcomeHelp('There are no numeric supplied reported scores in this source. Calculated pass rates are not substituted.');
    if (['failureRate','ruleRate','invalidRate'].includes(metric) && !cap.hasAssessed)
      return outcomeHelp('There are no assessed outcomes with positive valid + invalid counts in this source. A failure rate is undefined.');
    if ((trend || dateComparison) && cap.dates.length<2)
      return outcomeHelp('Time analysis requires at least two usable reporting dates in the loaded source.');
    if ((trend || dateComparison) && metric==='score' && cap.scoreDates.length<2)
      return outcomeHelp('At least two reporting dates need comparable values with numeric supplied scores.');
    if (dateComparison && dates.length!==0 && (dates.length!==2 || !dates.every(date=>cap.dates.includes(date))))
      return outcomeHelp('Specify two distinct ISO reporting dates present in the loaded source; unavailable dates are not substituted.');
    const lowest=/\b(lowest|least|fewest|smallest|worst|bottom|deteriorat\w*|declin\w*)\b/.test(q) ||
      !/\b(highest|most|largest|best|top)\b/.test(q) && /\b(minimum|min)\b/.test(q);
    const aggregation=/\b(average|mean)\b/.test(q)?'average':/\b(minimum|min)\b/.test(q)?'minimum':
      /\b(maximum|max)\b/.test(q)?'maximum':trend || dateComparison || compare?'average':lowest?'minimum':'maximum';
    const op=changes?'changes':dateComparison?'dates':trend?'trend':compare?'compare':summary && !rank && entity==='all'?'summary':'rank';
    if (changes && (entity!=='rule' || metric!=='score')) return outcomeHelp('Ask which rules improved or deteriorated between two reporting dates.');
    if (op==='summary' && (!metric || /\b(summary|overview|summarize|summarise)\b/.test(q))) metric='summary';
    const limit=outcomeLimit(question,q,entity);
    if (!Number.isInteger(limit)||limit<1||limit>100) return null;
    if (op==='rank' && entity==='rule' && metric==='score')
      return {action:'outcomeRank',limit,lowest,aggregation};
    return {action:'outcomeQuery',op,entity,metric:metric||'summary',aggregation,limit,lowest,dates,selectors};
  }
  function outcomeValue(plan,items,current) {
    if (plan.metric==='score') {
      const scored=items.filter(item=>item.scoreValue!==null);
      if (!scored.length) return null;
      const value=plan.aggregation==='average'?scored.reduce((mean,item,index)=>
        mean*(index/(index+1))+item.scoreValue/(index+1),0):
        scored.reduce((value,item)=>plan.aggregation==='minimum'?Math.min(value,item.scoreValue):Math.max(value,item.scoreValue),scored[0].scoreValue);
      return {value,outcomes:scored};
    }
    if (plan.metric==='invalidRate') {
      const assessed=items.filter(item=>item.rate!==null);
      if (!assessed.length) return null;
      const worst=assessed.reduce((a,b)=>a.rate<b.rate?a:b);
      return {value:worst.invalid/(worst.valid+worst.invalid),numerator:worst.invalid,denominator:worst.valid+worst.invalid,outcomes:assessed};
    }
    const assessed=items.filter(item=>item.valid+item.invalid>0);
    const summary=current.summarizeOutcomes(assessed);
    const failed=items.filter(item=>item.invalid>0);
    if (plan.metric==='ruleRate') return summary.rules?{value:summary.failed/summary.rules,numerator:summary.failed,denominator:summary.rules,outcomes:assessed}:null;
    const value={rules:()=>current.summarizeOutcomes(items).rules,assessedRules:()=>summary.rules,failedRules:()=>summary.failed,
      outcomes:()=>items.length,failedOutcomes:()=>failed.length,invalidCount:()=>items.reduce((max,item)=>Math.max(max,item.invalid),0)}[plan.metric]();
    return {value,outcomes:plan.metric==='failedRules'||plan.metric==='failedOutcomes'?failed:items};
  }
  function executeOutcome(plan,cap,current) {
    const items=current.outcomeRows;
    if (!items.length) return outcomeHelp('There are no usable rule outcomes in the current dashboard scope. Review the active filters.');
    if (plan.metric==='failureRate') return {action:'outcomeClarify',
      message:'Does "failure rate" mean failed distinct rules divided by assessed distinct rules, or the worst individual outcome invalid / (valid + invalid) rate? Populations and rules may overlap; these are not distinct impacted-record rates.',
      choices:[['Rule failure proportion','ruleRate'],['Worst outcome invalid rate','invalidRate']].map(([label,metric])=>({label,plan:{...plan,metric}}))};
    const ambiguous=plan.selectors.findIndex(ids=>ids.length>1);
    if (ambiguous>=0) return {action:'outcomeClarify',message:'That population name belongs to multiple domains. Choose the intended population identity.',
      choices:plan.selectors[ambiguous].map(id=>({label:cap.groups[plan.entity].find(group=>group.id===id).label,
        plan:{...plan,selectors:plan.selectors.map((ids,index)=>index===ambiguous?[id]:ids)}}))};
    const availableDates=[...new Set(items.map(item=>item.date).filter(Boolean))].sort();
    const dateOp=['dates','changes','trend'].includes(plan.op);
    if (dateOp && availableDates.length<2) return outcomeHelp('The active dashboard scope needs at least two reporting dates. Review the date and other filters.');
    const dates=plan.dates.length?plan.dates.slice().sort():availableDates.slice(-2);
    if (dateOp && !dates.every(date=>availableDates.includes(date)))
      return outcomeHelp('One or both requested reporting dates have no outcomes after the active filters. Dates were not substituted.');
    const makeEntry=(label,rows,extra={})=>{
      const value=outcomeValue(plan,rows,current);
      return value?{label,ruleKey:'',...value,...extra}:null;
    };
    let entries=[],difference,missingGroups=0;
    if (plan.op==='summary') {
      const metrics=plan.metric==='summary'?['rules','assessedRules','failedRules','outcomes','failedOutcomes']:[plan.metric];
      entries=metrics.map(metric=>({label:metric,ruleKey:'',...outcomeValue({...plan,metric},items,current)}));
    } else if (plan.op==='trend' || plan.op==='dates') {
      entries=(plan.op==='trend'?availableDates:dates).map(date=>makeEntry(date,items.filter(item=>item.date===date))).filter(Boolean);
      if (entries.length<2) return outcomeHelp('At least two reporting dates need comparable values after excluding missing scores or unassessed rates.');
      if (plan.op==='dates' && entries.length===2) difference=entries[1].value-entries[0].value;
    } else if (plan.op==='changes') {
      entries=current.summarizeOutcomes(items,'rule').populations.flatMap(group=>{
        const before=outcomeValue(plan,group.outcomes.filter(item=>item.date===dates[0]),current);
        const after=outcomeValue(plan,group.outcomes.filter(item=>item.date===dates[1]),current);
        if (!before || !after) return [];
        return [{label:group.label,ruleKey:group.ruleKey,value:after.value-before.value,before:before.value,after:after.value,
          outcomes:[...before.outcomes,...after.outcomes]}];
      }).filter(entry=>plan.lowest?entry.value<0:entry.value>0);
    } else {
      const groups=plan.entity==='all'?[{label:'Current scope',outcomes:items}]:
        current.summarizeOutcomes(items,plan.entity).populations;
      entries=groups.flatMap(group=>{
        if (['population','party'].includes(plan.entity) && !group.label) {missingGroups+=group.outcomes.length;return [];}
        if (plan.op==='compare' && !plan.selectors.some(ids=>ids.includes(outcomeGroupId(group)))) return [];
        const entry=makeEntry(current.labelOutcomeGroup(group),group.outcomes,{ruleKey:group.ruleKey||'',id:outcomeGroupId(group)});
        return entry?[entry]:[];
      });
      if (plan.op==='compare') {
        entries.sort((a,b)=>plan.selectors.findIndex(ids=>ids.includes(a.id))-plan.selectors.findIndex(ids=>ids.includes(b.id)));
        if (entries.length!==2) return outcomeHelp('Both selected groups need usable values in the active scope. Review the dashboard filters.');
        difference=entries[1].value-entries[0].value;
      }
    }
    if (['rank','changes'].includes(plan.op)) entries.sort((a,b)=>(plan.lowest?1:-1)*(a.value-b.value) || a.label.localeCompare(b.label) || a.ruleKey.localeCompare(b.ruleKey));
    const limit=['rank','changes'].includes(plan.op)?plan.limit:100;
    const analyzed=['dates','changes'].includes(plan.op)?items.filter(item=>dates.includes(item.date)):items;
    const boundary=entries[Math.min(entries.length,limit)-1]?.value;
    return {...plan,entries:entries.slice(0,limit),totalGroups:entries.length,scopeCount:items.length,
      dates:plan.op==='trend'?availableDates:dateOp?dates:[],
      boundaryTies:['rank','changes'].includes(plan.op)?entries.filter(entry=>entry.value===boundary).length:0,
      analyzedCount:analyzed.length,
      missingScores:plan.metric==='score'?analyzed.filter(item=>item.scoreValue===null).length:0,
      unassessedOutcomes:plan.metric.endsWith('Rate')?analyzed.filter(item=>item.valid+item.invalid===0).length:0,
      missingDates:dateOp?items.filter(item=>!item.date).length:0,missingGroups,difference};
  }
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
    if (context.outcomes) {
      const outcome=outcomePlan(question,q,context.outcomes);
      if (outcome!==undefined) return outcome;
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
    if (!plan || !['explain','report','quality','compareGroups','comparePeriods','rank','outcomeRank','outcomeQuery','outcomeHelp','customDashboard','clearDashboard'].includes(plan.action)) return null;
    if (plan.action==='outcomeHelp') return context.outcomes && typeof plan.message==='string' && plan.message.length<=600 &&
      Object.keys(plan).every(key=>['action','message'].includes(key))?{...plan}:null;
    if (plan.action==='outcomeQuery') {
      const cap=context.outcomes;
      if (!cap?.mapped || Object.keys(plan).some(key=>!['action','op','entity','metric','aggregation','limit','lowest','dates','selectors'].includes(key)) ||
          !['summary','rank','compare','trend','dates','changes'].includes(plan.op) ||
          !['all','rule','population','party'].includes(plan.entity) ||
          !['summary','rules','assessedRules','failedRules','outcomes','failedOutcomes','invalidCount','score','failureRate','ruleRate','invalidRate'].includes(plan.metric) ||
          !['minimum','maximum','average'].includes(plan.aggregation) ||
          !Number.isInteger(plan.limit)||plan.limit<1||plan.limit>100||typeof plan.lowest!=='boolean' ||
          !Array.isArray(plan.dates)||![0,2].includes(plan.dates.length)||new Set(plan.dates).size!==plan.dates.length||
          !plan.dates.every(date=>cap.dates.includes(date)) || !Array.isArray(plan.selectors) ||
          (plan.dates.length>0&&!['dates','changes'].includes(plan.op)) ||
          (plan.op==='compare' ? plan.selectors.length!==2:plan.selectors.length!==0) ||
          !plan.selectors.every(ids=>Array.isArray(ids)&&ids.length>0&&new Set(ids).size===ids.length&&
            ids.every(id=>cap.groups[plan.entity]?.some(group=>group.id===id))) ||
          (plan.metric==='summary' && plan.op!=='summary') ||
          (plan.entity==='population'&&!cap.groups.population.length) || (plan.entity==='party'&&!cap.groups.party.length) ||
          (plan.metric==='score'&&!cap.hasScores) ||
          (['dates','trend','changes'].includes(plan.op)&&cap.dates.length<2) ||
          (plan.op==='changes'&&(plan.entity!=='rule'||plan.metric!=='score')) ||
          (plan.op==='compare'&&plan.selectors[0].some(id=>plan.selectors[1].includes(id)))) return null;
      return {...plan,dates:[...plan.dates],selectors:plan.selectors.map(ids=>[...ids])};
    }
    if (plan.action==='outcomeRank') {
      if (!context.outcomes || Object.keys(plan).some(key=>!['action','limit','lowest','aggregation'].includes(key)) ||
          !Number.isInteger(plan.limit) || plan.limit<1 || plan.limit>100 ||
          typeof plan.lowest!=='boolean' || !['minimum','maximum','average'].includes(plan.aggregation)) return null;
      return {action:'outcomeRank',limit:plan.limit,lowest:plan.lowest,aggregation:plan.aggregation};
    }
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
    if (action==='rank' && (context.outcomes || !dimension || !measure ||
        (months!==undefined && (!Array.isArray(months)||months.length!==3||!months.every(month=>context.months.includes(month)))) ||
        (plan.status!==undefined && !context.groups[plan.status]?.some(value=>/^(closed )?won$/.test(normalize(value)))))) return null;
    return {action,measure,dimension,chart,period,months,groups,status:plan.status,lowest:plan.lowest===true};
  }
  function execute(plan, context, rows, columns, current) {
    if(plan.action==='clearDashboard')return plan;
    if(plan.action==='outcomeHelp')return plan;
    if(plan.action==='outcomeQuery')return executeOutcome(plan,context.outcomes,current);
    if (plan.action==='outcomeRank') {
      let scopeCount=0, missingScores=0;
      const entries=[];
      for (const group of current.outcomeGroups) {
        scopeCount+=group.outcomes.length;
        const scored=group.outcomes.filter(item=>item.scoreValue!==null);
        missingScores+=group.outcomes.length-scored.length;
        if (!scored.length) continue;
        const {value}=outcomeValue({...plan,metric:'score'},scored,current);
        entries.push({label:group.label,ruleKey:group.ruleKey,value,outcomes:scored});
      }
      const direction=plan.lowest?1:-1;
      entries.sort((a,b)=>direction*(a.value-b.value) || a.label.localeCompare(b.label) || a.ruleKey.localeCompare(b.ruleKey));
      return {...plan,scopeCount,missingScores,totalRules:entries.length,entries:entries.slice(0,plan.limit)};
    }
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
  return {plan,validate,execute,outcomeSuggestions,outcomeGroupId};
})();
