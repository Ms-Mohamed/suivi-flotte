'use strict';
/* Application chauffeur : textes + parcours de la maquette validée + connexion au serveur. */
const T = {
  fr:{ login_title:'Application chauffeur', login_email:'Email', login_pass:'Mot de passe', login_btn:'Se connecter', loading:'Chargement…', net_on:'En ligne', net_off:'Hors ligne', not_driver:'Ce compte n’est pas un compte chauffeur', session_expired:'Session expirée, reconnectez-vous', logout:'Se déconnecter', logout_pending:'Des envois attendent le réseau. Se déconnecter quand même ?', photo_warn:'Photo non envoyée', rejected:'Refusé', retry:'Réessayer', discard:'Supprimer', validated:'Validé par le bureau', hist_offline:'Pas de réseau : annulation impossible', no_dossier:'Aucun dossier en cours', dos_ref:'Dossier', dos_truck:'Camion', dos_trailer:'Remorque', dos_advance:'Avance',
    dossier:'Dossier', sent:'envoyés', waiting:'en attente', advance:'Avance reçue', spent:'Dépensé', left:'Reste',
    trip:'Mon voyage', fuel:'Carburant', costs:'Frais', check:'Contrôle',
    trip_s:'Journée · Bateau · Port · Client', trip_s_nat:'Journée · Port · Client · Passation', fuel_s:'Gasoil · AdBlue', cost_s:'Parking · Téléphone…', check_s:'Photos marchandise',
    next:'Suivant', send:'ENVOYER AU BUREAU', confirm:'Vérifiez puis envoyez',
    sent_ok:'Envoyé au bureau !', saved_off:'Enregistré', saved_off2:'Sera envoyé dès que le réseau revient',
    take_photo:'Prendre une photo', retake:'Reprendre', photo_ok:'Photo prise ✔',
    q_action:'Que voulez-vous faire ?', start_day:'Début de journée', arrived:'Je suis arrivé', boat:'Bateau', weight:'Poids',
    q_km_start:'Compteur au départ ?', q_km_end:'Compteur à l’arrivée ?', q_boat:'Photo du billet du bateau', export:'Export', import:'Import', q_boat_dir:'Export ou Import ?',
    q_weight:'Poids de la marchandise ?', direction:'Sens', auto_time:'Date et heure (auto)',
    q_fuel_where:'Où avez-vous fait le plein ?', q_fuel_kind:'Gasoil ou AdBlue ?', q_fuel_price:'Photo + prix payé', diesel:'Gasoil', k_where:'Lieu', maroc:'Maroc', abroad:'Étranger', adblue:'AdBlue',
    q_fuel_photo:'Photo du ticket', q_litres:'Combien de litres ?', q_price:'Prix payé ?', q_km:'Compteur km ?',
    q_cost_type:'Quel frais ?', parking:'Parking', phone:'Téléphone', taxi:'Taxi', triptyque:'Triptyque', penalty:'Pénalité', other:'Autre',
    q_amount:'Montant ?', q_cost_photo:'Photo du reçu', rapport:'Rapport', rap_s:'Fin de journée · état du camion', q_rep_km:'Compteur km ce soir ?', q_fuel_lvl:'Niveau gasoil ?', q_adb_lvl:'Niveau AdBlue ?', lv_e:'Presque vide', lv_1:'¼', lv_2:'½', lv_3:'¾', lv_4:'Plein', q_state:'État du camion ?', st_ok:'Tout est OK', st_watch:'À surveiller', st_bad:'Problème / panne', q_probs:'Quel problème ?', pb_tires:'Pneus', pb_lights:'Feux', pb_brakes:'Freins', pb_fluids:'Huile / eau', pb_body:'Carrosserie', q_rep_photo:'Photo du problème', q_rep_place:'Où dort le camion ce soir ?', k_fuel:'Gasoil', k_adblue:'AdBlue', k_state:'État', k_probs:'Problèmes', q_other_text:'Quel frais ? (écrivez)', type_here:'Écrivez ici…', k_note:'Détail', optional:'facultatif', skip:'Passer sans photo',
    role_nat:'National', role_intl:'International', leg:'Tronçon', dos_leg:'Votre tronçon', dos_full:'Trajet complet', dos_handover:'Passation', dos_pickup:'Prise en charge', dos_other:'Autre chauffeur', act_handover:'Passation remorque', q_ho_dir:'Que faites-vous ?', ho_give:'Je remets la remorque', ho_take:'Je prends la remorque', q_ho_seal:'Numéro du scellé', q_ho_photo:'Photo remorque + scellé', q_ho_ok:'Marchandise et scellé en ordre ?', ho_ok:'Tout est en ordre', ho_issue:'Problème constaté', q_ho_note:'Quel problème ?', k_ho:'Passation', k_seal:'Scellé', demo_role:'Chauffeur :',
    
    sos:'Panne / Accident', sos_s:'Prévenir le bureau', q_sos_type:'Que se passe-t-il ?', sos_breakdown:'Panne', sos_accident:'Accident', sos_police:'Contrôle / amende', sos_other:'Autre problème', q_sos_roll:'Le camion peut-il rouler ?', yes:'Oui', no:'Non', q_sos_note:'Expliquez en quelques mots', q_sos_photo:'Photos de la situation', k_sos:'Urgence', k_roll:'Peut rouler', sos_ok:'Le bureau est prévenu, il va vous appeler', sos_off:'Pas de réseau : appelez le bureau directement !',
    q_receiver:'Nom de la personne qui reçoit', q_pod:'Photo du CMR signé', q_reserves:'Réserves sur la marchandise ?', rs_none:'Aucune', rs_yes:'Oui, avec réserves', q_res_note:'Quelles réserves ?', k_receiver:'Reçu par', k_cmr:'CMR signé', k_reserves:'Réserves',
    act_border:'Douane / frontière', q_border:'Où en êtes-vous ?', b_arr:'Arrivé à la douane', b_dep:'Douane passée',
    dos_title:'Mon dossier', dos_client:'Client', dos_type:'Type', dos_route:'Trajet', dos_load:'Chargement', dos_deliver:'Livraison', dos_cargo:'Marchandise', dos_boat:'Bateau', dos_contact:'Contact client', dos_note:'Consignes',
    hist_title:'Envoyés', hist_cancel:'Annuler cet envoi', hist_confirm:'Oui, annuler', hist_keep:'Non', hist_locked:'Déjà vu par le bureau : appelez-le pour corriger', hist_done:'Envoi annulé', hist_empty:'Rien envoyé pour le moment', hist_sure:'Annuler cet envoi ?',
    office:'Bureau', call_office:'Appeler le bureau', send_msg:'Envoyer un message', msg_t:'Message au bureau', q_msg:'Quel message ?', q_msg_text:'Écrivez votre message', m_late:'Je serai en retard', m_wait:'J’attends (port, client, douane)', m_call:'Rappelez-moi', k_msg:'Message',
    
    k_kind:'Type', k_litres:'Litres', k_price:'Montant', k_km:'Compteur', k_cost:'Frais', k_amount:'Montant', k_photo:'Photo', k_action:'Action', k_weight:'Poids',
    ck_title:'Photos de contrôle', ck_cargo:'Marchandise', ck_seal:'Plomb / scellé', ck_trailer:'Remorque', ck_cmr:'CMR', ck_pack:'Packing list', ck_truck:'Camion',
    ck_left:'restantes', ck_done:'Tout est photographié ✔', ck_send:'ENVOYER LES PHOTOS', ck_hint:'Touchez une case pour prendre la photo',
    day:'Jour', since:'depuis le', remind:'Pensez à pointer le début de journée', q_sens:'Export ou Import ?', q_place:'Où êtes-vous ?', p_tanger:'Tanger Med', p_alg:'Algeciras', k_place:'Lieu', act_port:'Arrivée au port', act_client:'Chez le client', act_tank:'Niveau réservoir', q_port:'Quel port ?', q_client:'Chez le client', c_arr:'Je suis arrivé', c_dep:'Je pars', q_tank_when:'Quand ?', t_dep:'Départ Tanger', t_arr:'Arrivée Tanger', q_tank_l:'Litres dans le réservoir ?', k_tank:'Réservoir', direction:'Sens', export:'Export', import:'Import',
    demo_off:'Simuler : pas de réseau', demo_note:'Maquette — données fictives', km:'km', kg:'kg', L:'L', dh:'DH' },
  ar:{ login_title:'تطبيق السائق', login_email:'البريد الإلكتروني', login_pass:'كلمة المرور', login_btn:'تسجيل الدخول', loading:'جارٍ التحميل…', net_on:'متصل', net_off:'غير متصل', not_driver:'هذا الحساب ليس حساب سائق', session_expired:'انتهت الجلسة، سجّل الدخول من جديد', logout:'تسجيل الخروج', logout_pending:'هناك إرسالات في انتظار الشبكة. تسجيل الخروج رغم ذلك؟', photo_warn:'لم تُرسل الصورة', rejected:'مرفوض', retry:'إعادة المحاولة', discard:'حذف', validated:'اعتمده المكتب', hist_offline:'لا توجد شبكة: لا يمكن الإلغاء', no_dossier:'لا يوجد ملف حالي', dos_ref:'الملف', dos_truck:'الشاحنة', dos_trailer:'المقطورة', dos_advance:'السلفة',
    dossier:'الملف', sent:'تم الإرسال', waiting:'في الانتظار', advance:'السلفة المستلمة', spent:'المصاريف', left:'المتبقي',
    trip:'رحلتي', fuel:'الوقود', costs:'المصاريف', check:'المراقبة',
    trip_s:'اليوم · الباخرة · الميناء · الزبون', trip_s_nat:'اليوم · الميناء · الزبون · التسليم', fuel_s:'الكازوال · أدبلو', cost_s:'موقف · هاتف…', check_s:'صور البضاعة',
    next:'التالي', send:'إرسال إلى المكتب', confirm:'راجع ثم أرسل',
    sent_ok:'تم الإرسال إلى المكتب!', saved_off:'تم الحفظ', saved_off2:'سيتم الإرسال عند عودة الشبكة',
    take_photo:'التقاط صورة', retake:'إعادة الالتقاط', photo_ok:'تم التقاط الصورة ✔',
    q_action:'ماذا تريد أن تفعل؟', start_day:'بداية اليوم', arrived:'وصلت', boat:'الباخرة', weight:'الوزن',
    q_km_start:'عداد الكيلومترات عند الانطلاق؟', q_km_end:'عداد الكيلومترات عند الوصول؟', q_boat:'صورة تذكرة الباخرة', export:'تصدير', import:'استيراد', q_boat_dir:'تصدير أم استيراد؟',
    q_weight:'وزن البضاعة؟', direction:'الاتجاه', auto_time:'التاريخ والساعة (تلقائي)',
    q_fuel_where:'أين قمت بالتعبئة؟', q_fuel_kind:'كازوال أم أدبلو؟', q_fuel_price:'الصورة + المبلغ المدفوع', diesel:'كازوال', k_where:'المكان', maroc:'المغرب', abroad:'الخارج', adblue:'أدبلو',
    q_fuel_photo:'صورة الوصل', q_litres:'كم لتر؟', q_price:'المبلغ المدفوع؟', q_km:'عداد الكيلومترات؟',
    q_cost_type:'أي مصروف؟', parking:'موقف', phone:'هاتف', taxi:'طاكسي', triptyque:'تريبتيك', penalty:'غرامة', other:'آخر',
    q_amount:'المبلغ؟', q_cost_photo:'صورة الوصل', rapport:'التقرير', rap_s:'نهاية اليوم · حالة الشاحنة', q_rep_km:'عداد الكيلومترات هذا المساء؟', q_fuel_lvl:'مستوى الكازوال؟', q_adb_lvl:'مستوى أدبلو؟', lv_e:'شبه فارغ', lv_1:'¼', lv_2:'½', lv_3:'¾', lv_4:'ممتلئ', q_state:'حالة الشاحنة؟', st_ok:'كل شيء بخير', st_watch:'تحتاج مراقبة', st_bad:'مشكل / عطل', q_probs:'أي مشكل؟', pb_tires:'العجلات', pb_lights:'الأضواء', pb_brakes:'الفرامل', pb_fluids:'الزيت / الماء', pb_body:'الهيكل', q_rep_photo:'صورة المشكل', q_rep_place:'أين تبيت الشاحنة الليلة؟', k_fuel:'الكازوال', k_adblue:'أدبلو', k_state:'الحالة', k_probs:'المشاكل', q_other_text:'أي مصروف؟ (اكتب)', type_here:'اكتب هنا…', k_note:'التفاصيل', optional:'اختياري', skip:'متابعة بدون صورة',
    role_nat:'وطني', role_intl:'دولي', leg:'المرحلة', dos_leg:'مرحلتك', dos_full:'المسار الكامل', dos_handover:'التسليم بين السائقين', dos_pickup:'الاستلام', dos_other:'السائق الآخر', act_handover:'تسليم / استلام المقطورة', q_ho_dir:'ماذا تفعل؟', ho_give:'أسلّم المقطورة', ho_take:'أستلم المقطورة', q_ho_seal:'رقم الختم', q_ho_photo:'صورة المقطورة + الختم', q_ho_ok:'البضاعة والختم سليمان؟', ho_ok:'كل شيء سليم', ho_issue:'تم رصد مشكل', q_ho_note:'ما هو المشكل؟', k_ho:'العملية', k_seal:'الختم', demo_role:'السائق:',
    
    sos:'عطل / حادث', sos_s:'إبلاغ المكتب', q_sos_type:'ماذا حدث؟', sos_breakdown:'عطل', sos_accident:'حادث', sos_police:'مراقبة / مخالفة', sos_other:'مشكل آخر', q_sos_roll:'هل تستطيع الشاحنة السير؟', yes:'نعم', no:'لا', q_sos_note:'اشرح باختصار', q_sos_photo:'صور الوضعية', k_sos:'طارئ', k_roll:'تستطيع السير', sos_ok:'تم إبلاغ المكتب وسيتصل بك', sos_off:'لا توجد شبكة: اتصل بالمكتب مباشرة!',
    q_receiver:'اسم الشخص المستلم', q_pod:'صورة CMR الموقّع', q_reserves:'تحفظات على البضاعة؟', rs_none:'لا شيء', rs_yes:'نعم، مع تحفظات', q_res_note:'ما هي التحفظات؟', k_receiver:'استلمها', k_cmr:'CMR موقّع', k_reserves:'التحفظات',
    act_border:'الجمارك / الحدود', q_border:'أين وصلت؟', b_arr:'وصلت إلى الجمارك', b_dep:'تجاوزت الجمارك',
    dos_title:'ملفي', dos_client:'الزبون', dos_type:'النوع', dos_route:'المسار', dos_load:'التحميل', dos_deliver:'التسليم', dos_cargo:'البضاعة', dos_boat:'الباخرة', dos_contact:'اتصال الزبون', dos_note:'تعليمات',
    hist_title:'المرسل', hist_cancel:'إلغاء هذا الإرسال', hist_confirm:'نعم، ألغِ', hist_keep:'لا', hist_locked:'اطلع عليه المكتب: اتصل به للتصحيح', hist_done:'تم إلغاء الإرسال', hist_empty:'لم يُرسل شيء بعد', hist_sure:'إلغاء هذا الإرسال؟',
    office:'المكتب', call_office:'اتصل بالمكتب', send_msg:'أرسل رسالة', msg_t:'رسالة إلى المكتب', q_msg:'أي رسالة؟', q_msg_text:'اكتب رسالتك', m_late:'سأتأخر', m_wait:'أنتظر (ميناء، زبون، جمارك)', m_call:'اتصل بي', k_msg:'الرسالة',
    
    k_kind:'النوع', k_litres:'اللترات', k_price:'المبلغ', k_km:'العداد', k_cost:'المصروف', k_amount:'المبلغ', k_photo:'الصورة', k_action:'العملية', k_weight:'الوزن',
    ck_title:'صور المراقبة', ck_cargo:'البضاعة', ck_seal:'الختم', ck_trailer:'المقطورة', ck_cmr:'CMR', ck_pack:'قائمة التعبئة', ck_truck:'الشاحنة',
    ck_left:'متبقية', ck_done:'تم تصوير كل شيء ✔', ck_send:'إرسال الصور', ck_hint:'المس المربع لالتقاط الصورة',
    day:'اليوم', since:'منذ', remind:'لا تنس تسجيل بداية اليوم', q_sens:'تصدير أم استيراد؟', q_place:'أين أنت؟', p_tanger:'طنجة المتوسط', p_alg:'الجزيرة الخضراء', k_place:'المكان', act_port:'الوصول إلى الميناء', act_client:'عند الزبون', act_tank:'مستوى الخزان', q_port:'أي ميناء؟', q_client:'عند الزبون', c_arr:'وصلت', c_dep:'سأغادر', q_tank_when:'متى؟', t_dep:'الانطلاق من طنجة', t_arr:'الوصول إلى طنجة', q_tank_l:'كم لتر في الخزان؟', k_tank:'الخزان', direction:'الاتجاه', export:'تصدير', import:'استيراد',
    demo_off:'محاكاة: لا توجد شبكة', demo_note:'نموذج تجريبي — بيانات وهمية', km:'كم', kg:'كلغ', L:'ل', dh:'درهم' }
};
const stateSteps=(d)=>[
  {k:'state', type:'choice', q:'q_state', opts:[['ok','✅','st_ok'],['watch','⚠️','st_watch'],['bad','🛑','st_bad']], cols:3},
  ...(d.state&&d.state!=='ok'?[{k:'probs', type:'multi', q:'q_probs', opts:[['tires','🛞','pb_tires'],['lights','💡','pb_lights'],['brakes','🛑','pb_brakes'],['fluids','🛢️','pb_fluids'],['body','🚛','pb_body'],['other','➕','other']]},{k:'photo', type:'photo', q:'q_rep_photo', opt:true}]:[]) ];
const stateLines=(d)=>[['k_state',t('st_'+d.state)],
  ...(d.probs&&d.probs.length&&d.state!=='ok'?[['k_probs',d.probs.map(x=>t('pb_'+x)).join(', ').replace('pb_other',t('other'))]]:[]),
  ...(d.photo&&d.state!=='ok'?[['k_photo','✔']]:[]) ];

const WIZ = {
  fuel:{ accent:'var(--fuel)', title:'fuel', steps:()=>[
    ...(S.role==='intl'?[{k:'kind', type:'choice', q:'q_fuel_where', opts:[['maroc','🇲🇦','maroc'],['abroad','🇪🇸','abroad']], cols:2}]:[]),
    {k:'product', type:'choice', q:'q_fuel_kind', opts:[['diesel','⛽','diesel'],['adblue','💧','adblue']], cols:2},
    {k:'photo', type:'photo', q:'q_fuel_photo'},
    {k:'litres', type:'num', q:'q_litres', unit:'L'},
    {k:'km', type:'num', q:'q_km', unit:'km'} ],
    summary:(d)=>[['k_where',t(d.kind||'maroc')],['k_kind',t(d.product)],['k_litres',d.litres+' '+t('L')],['k_km',d.km+' '+t('km')],['k_photo','✔']],
    onSend:()=>{} },
  cost:{ accent:'var(--cost)', title:'costs', steps:(d)=>[
    {k:'sens', type:'choice', q:'q_sens', opts:[['export','⬆️','export'],['import','⬇️','import']], cols:2},
    {k:'type', type:'choice', q:'q_cost_type', opts:[['triptyque','📄','triptyque'],...(d.sens==='export'?[['phone','📞','phone']]:[]),['parking','🅿️','parking'],['taxi','🚕','taxi'],['penalty','⚠️','penalty'],['other','➕','other']], cols:2},
    ...(d.type==='other'?[{k:'note', type:'text', q:'q_other_text'}]:[]),
    {k:'amount', type:'money', q:'q_amount', cur:()=>'dh'},
    ...(['taxi','phone'].includes(d.type)?[]:[{k:'photo', type:'photo', q:'q_cost_photo', opt:true}]) ],
    summary:(d)=>[['direction',t(d.sens)],['k_cost',t(d.type)],...(d.note?[['k_note',d.note]]:[]),['k_amount',moneyTxt(d.amount)],['auto_time',nowTxt()],...(d.photo?[['k_photo','✔']]:[])],
    onSend:(d)=>{ S.spentDh += d.amount.cur==='eur' ? d.amount.v*RATE : d.amount.v; } },
  rapport:{ accent:'var(--rep)', title:'rapport', steps:(d)=>[
    {k:'km', type:'num', q:'q_rep_km', unit:'km'},
    ...stateSteps(d),
    {k:'place', type:'choice', q:'q_rep_place', cols:2, opts:[['tanger','🇲🇦','p_tanger'],['algeciras','🇪🇸','p_alg'],['client','🏭','act_client'],['other','➕','other']]} ],
    summary:(d)=>[['k_km',d.km+' '+t('km')],...stateLines(d),['k_place',t({tanger:'p_tanger',algeciras:'p_alg',client:'act_client',other:'other'}[d.place])],['auto_time',nowTxt()]],
    onSend:()=>{} },
  sos:{ accent:'#dc2626', title:'sos', steps:()=>[
    {k:'type', type:'choice', q:'q_sos_type', cols:2, opts:[['breakdown','🔧','sos_breakdown'],['accident','💥','sos_accident'],['police','👮','sos_police'],['other','➕','sos_other']]},
    {k:'roll', type:'choice', q:'q_sos_roll', cols:2, opts:[['yes','✅','yes'],['no','🛑','no']]},
    {k:'note', type:'text', q:'q_sos_note', opt:true},
    {k:'photo', type:'photo', q:'q_sos_photo', opt:true} ],
    summary:(d)=>[['k_sos',t('sos_'+d.type)],['k_roll',t(d.roll)],...(d.note?[['k_note',d.note]]:[]),...(d.photo?[['k_photo','✔']]:[]),['auto_time',nowTxt()]],
    onSend:()=>{} },
  msg:{ accent:'#0369a1', title:'msg_t', steps:(d)=>[
    {k:'msg', type:'choice', q:'q_msg', cols:2, opts:[['m_late','🕒','m_late'],['m_wait','⏳','m_wait'],['m_call','📞','m_call'],['other','✏️','other']]},
    ...(d.msg==='other'?[{k:'text', type:'text', q:'q_msg_text'}]:[]) ],
    summary:(d)=>[['k_msg',d.msg==='other'?d.text:t(d.msg)],['auto_time',nowTxt()]],
    onSend:()=>{} },
  trip:{ accent:'var(--trip)', title:'trip', steps:(d)=>{
      const intl=S.role==='intl';
      const acts=[['start','☀️','start_day'],['arrive','🏁','arrived'],['handover','🤝','act_handover'],...(intl?[['boat','🚢','boat']]:[]),['port','⚓','act_port'],['client','🏭','act_client'],...(intl?[['border','🛃','act_border']]:[]),['weight','⚖️','weight'],...(intl?[['tank','🛢️','act_tank']]:[]),['trailer','🚚','ck_trailer'],['truck','🚛','ck_truck']];
      const a=[{k:'action', type:'choice', q:'q_action', cols:2, opts:acts}];
      const ports=[['tanger','🇲🇦','p_tanger'],...(intl?[['algeciras','🇪🇸','p_alg']]:[])];
      const place={k:'place', type:'choice', q:'q_place', cols:2, opts:[...ports,['client','🏭','act_client'],['other','➕','other']]};
      if(d.action==='start') a.push(place,{k:'km', type:'num', q:'q_km_start', unit:'km'},...stateSteps(d));
      if(d.action==='arrive') a.push(place,{k:'km', type:'num', q:'q_km_end', unit:'km'});
      if(d.action==='boat') a.push({k:'dir', type:'choice', q:'q_boat_dir', opts:[['export','⬆️','export'],['import','⬇️','import']], cols:2},{k:'boatPhoto', type:'photo', q:'q_boat'});
      if(d.action==='port') a.push({k:'dir', type:'choice', q:'q_boat_dir', opts:[['export','⬆️','export'],['import','⬇️','import']], cols:2},
                                    ...(intl?[{k:'lieu', type:'choice', q:'q_port', cols:2, opts:ports}]:[]));
      if(d.action==='client') a.push({k:'cev', type:'choice', q:'q_client', cols:2, opts:[['arr','📍','c_arr'],['dep','🚪','c_dep']]});
      if(d.action==='client'&&d.cev==='dep'&&delivers()) a.push({k:'receiver', type:'text', q:'q_receiver'},{k:'pod', type:'photo', q:'q_pod'},{k:'reserves', type:'choice', q:'q_reserves', cols:2, opts:[['none','✅','rs_none'],['yes','⚠️','rs_yes']]},...(d.reserves==='yes'?[{k:'resNote', type:'text', q:'q_res_note'}]:[]));
      if(d.action==='handover') a.push({k:'hdir', type:'choice', q:'q_ho_dir', cols:2, opts:[['give','📤','ho_give'],['take','📥','ho_take']]},place,{k:'km', type:'num', q:'q_km', unit:'km'},{k:'seal', type:'text', q:'q_ho_seal'},{k:'photo', type:'photo', q:'q_ho_photo'},{k:'hok', type:'choice', q:'q_ho_ok', cols:2, opts:[['ok','✅','ho_ok'],['issue','⚠️','ho_issue']]},...(d.hok==='issue'?[{k:'hnote', type:'text', q:'q_ho_note'}]:[]));
      if(d.action==='border') a.push({k:'bev', type:'choice', q:'q_border', cols:2, opts:[['arr','📍','b_arr'],['dep','✅','b_dep']]});
      if(d.action==='weight') a.push({k:'dir', type:'choice', q:'q_boat_dir', opts:[['export','⬆️','export'],['import','⬇️','import']], cols:2},{k:'kg', type:'num', q:'q_weight', unit:'kg'});
      if(d.action==='tank') a.push({k:'when', type:'choice', q:'q_tank_when', cols:2, opts:[['dep','⬆️','t_dep'],['arr','⬇️','t_arr']]},{k:'tl', type:'num', q:'q_tank_l', unit:'L'});
      if(d.action==='trailer') a.push({k:'photo', type:'photo', q:'ck_trailer'});
      if(d.action==='truck') a.push({k:'photo', type:'photo', q:'ck_truck'});
      return a; },
    summary:(d)=>{ const lab={start:'start_day',arrive:'arrived',boat:'boat',port:'act_port',client:'act_client',weight:'weight',tank:'act_tank',trailer:'ck_trailer',truck:'ck_truck',border:'act_border',handover:'act_handover'};
      const r=[['k_action',t(lab[d.action])]];
      if(d.place) r.push(["k_place",t({tanger:"p_tanger",algeciras:"p_alg",client:"act_client",other:"other"}[d.place])]);
      if(d.lieu) r.push(['k_place',t(d.lieu==='tanger'?'p_tanger':'p_alg')]);
      if(d.cev) r.push(['k_action',t(d.cev==='arr'?'c_arr':'c_dep')]);
      if(d.km) r.push(['k_km',d.km+' '+t('km')]);
      if(d.dir) r.push(['direction',t(d.dir)]);
      if(d.kg) r.push(['k_weight',d.kg+' '+t('kg')]);
      if(d.tl) r.push(['k_tank',t(d.when==='dep'?'t_dep':'t_arr')+' · '+d.tl+' '+t('L')]);
      if((d.action==='trailer'||d.action==='truck')&&d.photo) r.push(['k_photo','✔']);
      if(d.action==='handover'&&d.hok) r.push(['k_ho',t(d.hdir==='give'?'ho_give':'ho_take')],['k_seal',d.seal],['k_photo','✔'],['k_state',d.hok==='ok'?t('ho_ok'):(d.hnote||t('ho_issue'))]);
      if(d.action==='start'&&d.state) r.push(...stateLines(d));
      if(d.action==='client'&&d.cev==='dep'&&delivers()&&d.receiver){ r.push(['k_receiver',d.receiver],['k_cmr','✔'],['k_reserves',d.reserves==='yes'?(d.resNote||t('rs_yes')):t('rs_none')]); }
      if(d.action==='border'&&d.bev) r.push(['k_action',t(d.bev==='arr'?'b_arr':'b_dep')]);
      r.push(['auto_time',nowTxt()]); return r; },
    onSend:(d)=>{ if(d.action==='start') S.startedToday=true; } }
};


/* ===================== Runtime : connexion au serveur Suivi Flotte (même origine, /api) ===================== */
const RATE = 10.8;                 // 1 € ≈ 10,8 DH (solde indicatif)
const CANCEL_MIN = 10;             // minutes pendant lesquelles un envoi peut être annulé (idem serveur)
const K = { token: 'sfd_token', me: 'sfd_me', queue: 'sfd_queue', lang: 'sfd_lang', mission: 'sfd_mission' };
const store = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* stockage refusé ou plein */ } },
};
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const telHref = (v) => String(v || '').replace(/[^\d+]/g, '');
const $ = (s) => document.querySelector(s);
const pad2 = (n) => String(n).padStart(2, '0');
const stamp = (d = new Date()) => ({ date: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`, heure: `${pad2(d.getHours())}:${pad2(d.getMinutes())}` });
const locale = () => (S.lang === 'ar' ? 'ar-MA-u-nu-latn' : 'fr-FR');
const fmtAt = (at) => new Date(at).toLocaleString(locale(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const nowTxt = () => fmtAt(Date.now());
const moneyTxt = (m) => (m ? m.v + ' ' + (m.cur === 'eur' ? '€' : t('dh')) : '');
const newId = () => `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const S = {
  lang: store.get(K.lang, 'fr'), screen: 'boot', wiz: null, checks: {}, checkBlobs: {}, delId: null, msg: '', loginErr: '', busy: false, sending: false,
  online: navigator.onLine, me: null, logs: [], missionId: store.get(K.mission), Q: store.get(K.queue, []), lastKind: '', lastOffline: false, role: 'intl',
};
const t = (k) => T[S.lang][k] || T.fr[k] || k;
const FR = (k) => T.fr[k] || k;    // le bureau lit le français : les libellés envoyés au serveur sont en français

/* ---------- Photos : stockées sur le téléphone (IndexedDB) tant qu'elles ne sont pas parties ---------- */
const memPhotos = new Map();
const idb = (() => {
  let p;
  const open = () => (p ||= new Promise((res, rej) => { const r = indexedDB.open('sfd', 1); r.onupgradeneeded = () => r.result.createObjectStore('photos'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const q = fn(db.transaction('photos', mode).objectStore('photos')); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); };
  return { put: (k, b) => tx('readwrite', (s) => s.put(b, k)), get: (k) => tx('readonly', (s) => s.get(k)), del: (k) => tx('readwrite', (s) => s.delete(k)) };
})();
const photoPut = async (k, b) => { memPhotos.set(k, b); try { await idb.put(k, b); } catch { /* navigation privée : reste en mémoire */ } };
const photoGet = async (k) => memPhotos.get(k) || idb.get(k).catch(() => null);
const photoDel = async (k) => { memPhotos.delete(k); try { await idb.del(k); } catch { /* ignore */ } };
const extOf = (b) => ({ 'image/png': 'png', 'image/webp': 'webp' }[b?.type] || 'jpg');
/** Réduit la photo (1600 px, JPEG) : 4-8 Mo → ~300 Ko, indispensable sur la 3G / 4G du camion. */
async function compress(file) {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.75));
    return blob && blob.size < file.size ? blob : file;
  } catch { return file; }
}
let pickerInput = null;   // référence globale : sinon le navigateur peut jeter le champ pendant que l'appareil photo est ouvert et la photo n'arrive jamais
function pickPhoto(cb) {
  pickerInput?.remove();
  const i = pickerInput = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.setAttribute('capture', 'environment');
  i.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;width:1px;height:1px';
  let done = false;
  const take = async () => { const f = i.files && i.files[0]; if (!f || done) return; done = true; try { cb(await compress(f)); } finally { i.remove(); if (pickerInput === i) pickerInput = null; } };
  i.addEventListener('change', take);
  i.addEventListener('cancel', () => { i.remove(); if (pickerInput === i) pickerInput = null; });
  // Certains téléphones ne déclenchent pas « change » au retour de l'appareil photo : on revérifie quand l'application reprend la main.
  const recheck = () => { if (!done && i.files && i.files.length) take(); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(recheck, 400); });
  window.addEventListener('focus', () => setTimeout(recheck, 400), { once: false });
  document.body.appendChild(i); i.click();
}

/* ---------- API ---------- */
class ApiError extends Error { constructor(msg, status = 0, network = false) { super(msg); this.status = status; this.network = network; } }
/* ---------- Mode démonstration (hébergement statique, sans serveur) : tout reste sur le téléphone ---------- */
let demoP;
const isDemo = () => (demoP ||= (async () => {
  let r;
  try { r = await fetch('/api/health', { cache: 'no-store' }); }
  catch { return store.get('sfd_demo') === true; }   // pas de réseau : on garde la dernière réponse connue
  const j = await r.json().catch(() => null);          // pas du JSON (page d'accueil d'un hébergement statique) = pas de serveur
  const d = !(r.ok && j && j.ok === true); store.set('sfd_demo', d); return d;
})());
const DEMO_ME = { employe: { _id: 'demo-emp', nom: 'Karim (démo)', matricule: 'C01' }, truck: { _id: 'demo-truck', immatriculation: '5028-D-40' }, bureau: { societe: 'Démo', telephone: '' },
  missions: [{ _id: 'demo-m1', ref: 'D-2026-001', client: 'Client Export', statut: 'en_cours', leg: 1, legs: 1, avance: 1500, trajets: [{ depart: 'Tanger', arrivee: 'Rotterdam', dateDepart: new Date().toISOString().slice(0, 10), dateArrivee: '', truck: { _id: 'demo-truck', immatriculation: '5028-D-40' }, remorque: '' }], autres: [] }], aujourdhui: [] };
function demoApi(path, { method, body }) {
  const logs = () => store.get('sfd_demo_logs') || [];
  if (path === '/auth/login') return { token: 'demo', user: { role: 'chauffeur' } };
  if (path === '/driver/me') return DEMO_ME;
  if (path === '/driver/logs' && method === 'GET') return { items: logs() };
  if (path === '/driver/logs' && method === 'POST') {
    const now = new Date(); const l = { ...body, _id: `demo-${now.getTime()}`, date: body.date || now.toISOString().slice(0, 10), heure: body.heure || now.toTimeString().slice(0, 5), photos: [], valide: false };
    store.set('sfd_demo_logs', [l, ...logs()]); return l;
  }
  const ph = path.match(/^\/driver\/logs\/([^/]+)\/photos$/);
  if (ph) { store.set('sfd_demo_logs', logs().map((l) => (l._id === ph[1] ? { ...l, photos: [...l.photos, { nom: 'photo' }] } : l))); return {}; }
  const del = path.match(/^\/driver\/logs\/([^/]+)$/);
  if (del && method === 'DELETE') { store.set('sfd_demo_logs', logs().filter((l) => l._id !== del[1])); return { ok: true }; }
  return {};
}
async function api(path, { method = 'GET', body, raw, name } = {}) {
  if (await isDemo()) return demoApi(path, { method, body, raw });
  const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), raw ? 90000 : 20000);
  const headers = {}; const token = store.get(K.token); if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (raw) { headers['Content-Type'] = 'application/octet-stream'; headers['X-Filename'] = encodeURIComponent(name || 'photo.jpg'); payload = raw; }
  else if (body) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  let res;
  try { res = await fetch('/api' + path, { method, headers, body: payload, signal: ctrl.signal }); }
  catch { throw new ApiError(t('net_off'), 0, true); }
  finally { clearTimeout(timer); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || `Erreur ${res.status}`, res.status, false);
  return data;
}
function setOnline(v) { if (S.online !== v) { S.online = v; softRender(); } }
const softRender = () => { if (S.screen !== 'wiz' && S.screen !== 'login' && S.screen !== 'ok') render(); };

/* ---------- Données du chauffeur connecté ---------- */
const empId = () => S.me?.employe?._id || null;
const mine = () => S.Q.filter((e) => e.emp === empId());
const mission = () => S.me?.missions?.find((m) => m._id === S.missionId) || S.me?.missions?.[0] || null;
const legTruck = (m) => m?.trajets?.[0]?.truck || S.me?.truck || null;
const delivers = () => { const m = mission(); return !m || !m.leg || m.leg === m.legs; };   // le dernier tronçon livre le client : signature du CMR
const costDh = (b) => (b.data?.devise === 'eur' ? b.montant * RATE : b.montant);
function spentDh() {
  const id = mission()?._id || null; let s = 0; const seen = new Set();
  for (const l of S.logs) if (l.action === 'frais' && (l.mission || null) === id) { s += costDh(l); if (l.clientId) seen.add(l.clientId); }
  for (const e of mine()) if (e.body.action === 'frais' && (e.body.mission || null) === id && !seen.has(e.id) && e.status !== 'error') s += costDh(e.body);
  return s;
}
const advanceDh = () => mission()?.avance || 0;
const sentToday = () => S.logs.filter((l) => l.date === stamp().date).length;
const pendingCount = () => mine().filter((e) => e.status !== 'sent').length;
function startedToday() {
  const today = stamp().date;
  return S.logs.some((l) => l.type === 'debut' && l.date === today) || mine().some((e) => e.body.type === 'debut' && e.body.date === today && e.status !== 'error');
}
function dayInfo() {
  const m = mission(); const start = m?.trajets?.[0]?.dateDepart || stamp().date;
  const n = Math.max(1, Math.floor((Date.parse(stamp().date) - Date.parse(start)) / 864e5) + 1);
  const [y, mo, d] = start.split('-'); return { n, since: `${d}/${mo}`, y };
}

async function refreshData() {
  const [me, logs] = await Promise.all([api('/driver/me'), api('/driver/logs')]);
  S.me = me; S.logs = logs.items || []; store.set(K.me, me);
  if (!me.missions.some((m) => m._id === S.missionId)) { S.missionId = me.missions[0]?._id || null; store.set(K.mission, S.missionId); }
  setOnline(true);
}

/* ---------- Envoi : file d'attente locale, rejouable sans doublon (clientId) ---------- */
const saveQ = () => { if (S.Q.length > 80) S.Q = [...S.Q.filter((e) => e.status !== 'sent').slice(0, 80), ...S.Q.filter((e) => e.status === 'sent').slice(0, 20)]; store.set(K.queue, S.Q); };
const stateNote = (d) => (d.state && d.state !== 'ok' ? `${FR('st_' + d.state)}${d.probs?.length ? ' : ' + d.probs.map((x) => FR(x === 'other' ? 'other' : 'pb_' + x)).join(', ') : ''}` : '');
const placeFr = (p) => FR({ tanger: 'p_tanger', algeciras: 'p_alg', client: 'act_client', other: 'other' }[p] || 'other');
const ACT_TITLE = { arrivee: 'arrived', rapport: 'rapport', port: 'act_port', client_arr: 'act_client', client_dep: 'act_client', bateau: 'boat', douane_arr: 'act_border', douane_dep: 'act_border', poids: 'weight', reservoir: 'act_tank', passation: 'act_handover', remorque: 'ck_trailer', camion: 'ck_truck', frais: 'costs', sos: 'sos', message: 'msg_t', controle_photos: 'check' };
const TYPE_TITLE = { debut: 'start_day', fin: 'rapport', plein: 'fuel', document: 'check', controle: 'check', evenement: 'msg_t' };
const titleKey = (b) => ACT_TITLE[b.action] || TYPE_TITLE[b.type] || 'msg_t';

function tripEntry(b, d, photos) {
  const A = d.action;
  if (A === 'start') { Object.assign(b, { type: 'debut', moment: 'depart', km: +d.km, note: stateNote(d), data: { lieu: placeFr(d.place), ...(d.state ? { etat: FR('st_' + d.state) } : {}) } }); if (d.state && d.state !== 'ok') photos.push('photo'); return; }
  if (A === 'arrive') { Object.assign(b, { type: 'fin', action: 'arrivee', km: +d.km, data: { lieu: placeFr(d.place) } }); return; }
  b.type = 'evenement';
  if (A === 'boat') { Object.assign(b, { action: 'bateau', data: { sens: FR(d.dir) } }); photos.push('boatPhoto'); }
  else if (A === 'port') Object.assign(b, { action: 'port', data: { sens: FR(d.dir), port: FR(d.lieu === 'algeciras' ? 'p_alg' : 'p_tanger') } });
  else if (A === 'client' && d.cev === 'arr') Object.assign(b, { action: 'client_arr', data: {} });
  else if (A === 'client') { Object.assign(b, { action: 'client_dep', data: d.receiver ? { recepteur: d.receiver, reserves: d.reserves === 'yes' ? (d.resNote || FR('rs_yes')) : FR('rs_none') } : {} }); if (d.pod) photos.push('pod'); }
  else if (A === 'border') Object.assign(b, { action: d.bev === 'arr' ? 'douane_arr' : 'douane_dep', data: {} });
  else if (A === 'weight') Object.assign(b, { action: 'poids', data: { sens: FR(d.dir), kg: +d.kg } });
  else if (A === 'tank') Object.assign(b, { action: 'reservoir', data: { quand: FR(d.when === 'dep' ? 't_dep' : 't_arr'), litres: +d.tl } });
  else if (A === 'handover') { Object.assign(b, { action: 'passation', km: +d.km, note: d.hnote || '', data: { sens: FR(d.hdir === 'give' ? 'ho_give' : 'ho_take'), lieu: placeFr(d.place), scelle: d.seal || '', etat: FR(d.hok === 'ok' ? 'ho_ok' : 'ho_issue'), probleme: d.hnote || '' } }); photos.push('photo'); }
  else if (A === 'trailer') { Object.assign(b, { action: 'remorque', data: {} }); photos.push('photo'); }
  else if (A === 'truck') { Object.assign(b, { action: 'camion', data: {} }); photos.push('photo'); }
}
/** Traduit un parcours de l'assistant en relevé du serveur : début / fin / plein gardent leur type (fiche km, validation des pleins), le reste part en « événement ». */
const base = (m) => ({ ...(m?._id ? { mission: m._id } : {}), ...(legTruck(m)?._id ? { truck: legTruck(m)._id } : {}), remorque: m?.trajets?.[0]?.remorque || '', ...stamp(), action: '', data: {}, note: '' });
function buildEntry(kind, d) {
  const m = mission();
  const b = base(m);
  const photos = [];
  if (kind === 'fuel') { Object.assign(b, { type: 'plein', litres: +d.litres, km: +d.km, produit: d.product, montant: 0, data: { lieu: FR(d.kind || 'maroc') } }); photos.push('photo'); }
  else if (kind === 'cost') { Object.assign(b, { type: 'evenement', action: 'frais', montant: d.amount.v, note: d.note || '', data: { sens: FR(d.sens), genre: FR(d.type), devise: d.amount.cur } }); photos.push('photo'); }
  else if (kind === 'rapport') { Object.assign(b, { type: 'fin', action: 'rapport', km: +d.km, note: stateNote(d), data: { etat: FR('st_' + (d.state || 'ok')), problemes: (d.probs || []).map((x) => FR(x === 'other' ? 'other' : 'pb_' + x)), lieu: placeFr(d.place) } }); if (d.state && d.state !== 'ok') photos.push('photo'); }
  else if (kind === 'sos') { Object.assign(b, { type: 'evenement', action: 'sos', note: d.note || '', data: { genre: FR('sos_' + d.type), roule: d.roll === 'yes' } }); photos.push('photo'); }
  else if (kind === 'msg') { const text = d.msg === 'other' ? d.text : FR(d.msg); Object.assign(b, { type: 'evenement', action: 'message', note: text, data: { texte: text } }); }
  else if (kind === 'trip') tripEntry(b, d, photos);
  return { b, photos };
}
async function enqueue(lines, b, blobs) {
  const id = newId(); b.clientId = id;
  const photoKeys = [];
  for (let n = 0; n < blobs.length; n++) { const key = `${id}#${n + 1}`; await photoPut(key, blobs[n]); photoKeys.push(key); }
  S.Q.unshift({ id, emp: empId(), lines, body: b, photoKeys, photosDone: 0, logId: null, status: 'pending', err: '', warn: '', at: Date.now() });
  saveQ(); flush();
}
async function sendEntry(e) {
  if (!e.logId) { const log = await api('/driver/logs', { method: 'POST', body: e.body }); e.logId = log._id; saveQ(); }
  while (e.photosDone < e.photoKeys.length) {
    const key = e.photoKeys[e.photosDone]; const blob = await photoGet(key);
    if (blob) {
      try { await api(`/driver/logs/${e.logId}/photos`, { method: 'POST', raw: blob, name: `${e.id}-${e.photosDone + 1}.${extOf(blob)}` }); }
      catch (err) { if (err.network || err.status === 401 || err.status >= 500) throw err; e.warn = `${t('photo_warn')} : ${err.message}`; }   // photo refusée : le relevé reste valable
    }
    await photoDel(key); e.photosDone++; saveQ();
  }
}
let flushing = false;
async function flush() {
  if (flushing || !store.get(K.token) || !S.me) return; flushing = true;
  try {
    for (const e of [...mine()].reverse()) {                    // le plus ancien d'abord
      if (e.status === 'sent' || e.status === 'error') continue;
      try { await sendEntry(e); e.status = 'sent'; e.err = ''; setOnline(true); }
      catch (err) {
        if (err.network) { setOnline(false); break; }
        if (err.status === 401) { await logout(true); break; }
        if (err.status >= 400 && err.status < 500) { e.status = 'error'; e.err = err.message; }   // refusé par le serveur : inutile de renvoyer tel quel
        else { e.err = err.message; break; }                                                         // erreur serveur : on réessaiera
      }
      saveQ();
    }
  } finally { flushing = false; saveQ(); }
  if (S.online && !mine().some((e) => e.status === 'pending')) { try { await refreshData(); } catch { /* sera retenté */ } }
  softRender();
}
async function ping() {
  if (await isDemo()) { setOnline(true); return; }
  try { const r = await fetch('/api/health', { cache: 'no-store' }); setOnline(r.ok); if (r.ok) flush(); } catch { setOnline(false); }
}

/* ---------- Connexion ---------- */
async function doLogin(email, password) {
  S.busy = true; S.loginErr = ''; render();
  try {
    const r = await api('/auth/login', { method: 'POST', body: { email, password } });
    if (r.user?.role !== 'chauffeur') throw new ApiError(t('not_driver'), 403);
    store.set(K.token, r.token); await refreshData(); S.screen = 'home'; flush();
  } catch (e) { store.set(K.token, null); S.me = null; S.loginErr = e.network ? t('net_off') : e.message; }
  S.busy = false; render();
}
async function logout(expired = false) {
  if (S.demo) { S.wiz = null; S.screen = 'home'; render(); return; }   // démo : pas de session à fermer
  if (!expired && pendingCount() && !window.confirm(t('logout_pending'))) return;
  store.set(K.token, null); store.set(K.me, null); S.me = null; S.logs = []; S.wiz = null; S.screen = 'login'; S.loginErr = expired ? t('session_expired') : '';
  // Serveur de démonstration : on rentre aussitôt comme chauffeur démo (un serveur normal répond 404 et l'écran de connexion reste).
  try { const r = await api('/auth/driver-demo', { method: 'POST' }); if (r.token) { store.set(K.token, r.token); return boot(); } } catch { /* connexion normale */ }
  render();
}

/* ---------- Assistant (parcours pas à pas) ---------- */
function start(kind) { S.wiz = { kind, i: 0, d: {}, tmp: '', curSel: null, blobs: {} }; S.screen = 'wiz'; render(); }
function stepsOf() { return WIZ[S.wiz.kind].steps(S.wiz.d); }
const curStep = () => stepsOf()[S.wiz.i];
function releaseWiz() { if (S.wiz) Object.values(S.wiz.d).forEach((v) => { if (typeof v === 'string' && v.startsWith('blob:')) URL.revokeObjectURL(v); }); S.wiz = null; }
function pick(k, v) { S.wiz.d[k] = v; S.wiz.tmp = ''; S.wiz.curSel = null; render(); setTimeout(() => { if (S.wiz && S.screen === 'wiz') { S.wiz.i++; render(); } }, 160); }
function tog(k, v) { const a = S.wiz.d[k] || []; S.wiz.d[k] = a.includes(v) ? a.filter((x) => x !== v) : [...a, v]; render(); }
function photo(k) { pickPhoto((blob) => { const old = S.wiz.d[k]; if (old) URL.revokeObjectURL(old); S.wiz.blobs[k] = blob; S.wiz.d[k] = URL.createObjectURL(blob); render(); }); }
function next() { S.wiz.i++; S.wiz.tmp = ''; S.wiz.curSel = null; render(); }
function key(k) { let v = S.wiz.tmp || ''; if (k === '⌫') v = v.slice(0, -1); else if (k === '.') { if (!v.includes('.') && v) v += '.'; } else if (v.length < 8) v += k; S.wiz.tmp = v; render(); }
function setCur(c) { S.wiz.curSel = c; render(); }
function numDone(k, money) { const v = parseFloat(S.wiz.tmp); S.wiz.d[k] = money ? { v, cur: S.wiz.curSel || 'dh' } : v; S.wiz.tmp = ''; S.wiz.curSel = null; S.wiz.i++; render(); }
function back() { if (S.wiz.i === 0) { go('home'); } else { S.wiz.i--; S.wiz.tmp = ''; S.wiz.curSel = null; render(); } }
function onText(el) { const s = curStep(); if (!s) return; S.wiz.d[s.k] = el.value.trim(); const b = $('#txtNext'); if (b) b.disabled = !(s.opt || el.value.trim()); }
function finish(kind) { S.lastKind = kind; S.lastOffline = !S.online; S.screen = 'ok'; render(); setTimeout(() => { if (S.screen === 'ok') { S.screen = 'home'; releaseWiz(); render(); } }, 1800); }
async function sendWiz() {
  if (S.sending) return; S.sending = true;
  try {
    const kind = S.wiz.kind, d = S.wiz.d, { b, photos } = buildEntry(kind, d);
    const lines = WIZ[kind].summary(d).filter(([k]) => k !== 'auto_time').slice(0, 3);
    await enqueue(lines, b, photos.map((k) => S.wiz.blobs[k]).filter(Boolean));
    finish(kind);
  } finally { S.sending = false; }
}
function ckPhoto(k) { pickPhoto((blob) => { if (S.checks[k]) URL.revokeObjectURL(S.checks[k]); S.checkBlobs[k] = blob; S.checks[k] = URL.createObjectURL(blob); render(); }); }
async function sendCheck() {
  if (S.sending) return; S.sending = true;
  try {
    const keys = Object.keys(S.checkBlobs), label = { cargo: 'ck_cargo', seal: 'ck_seal', cmr: 'ck_cmr', pack: 'ck_pack' };
    const m = mission();
    const b = { ...base(m), type: 'document', action: 'controle_photos', data: { pieces: keys.map((k) => FR(label[k])) }, note: '' };
    await enqueue([['k_photo', keys.length + ' ✔']], b, keys.map((k) => S.checkBlobs[k]));
    Object.values(S.checks).forEach((u) => URL.revokeObjectURL(u)); S.checks = {}; S.checkBlobs = {};
    finish('check');
  } finally { S.sending = false; }
}

/* ---------- Écrans ---------- */
function go(screen) { if (screen === 'home') releaseWiz(); S.screen = screen; S.delId = null; S.msg = ''; render(); }
function toggleLang() { S.lang = S.lang === 'fr' ? 'ar' : 'fr'; store.set(K.lang, S.lang); render(); }
function pickMission(id) { S.missionId = id; store.set(K.mission, id); render(); }
const sub = (title, accent, body) => `<div class="bar"><button class="back" data-c="go('home')">←</button><h2>${title}</h2></div><div class="body" style="--accent:${accent}">${body}</div><div class="pad-bottom"></div>`;

function loginScreen() {
  return `<div class="login"><div class="login-top"><button class="lang" data-c="toggleLang()">${S.lang === 'fr' ? 'عربي' : 'Français'}</button></div>
    <div class="login-logo">🚛</div><h1>${t('login_title')}</h1>

    <form id="loginForm" autocomplete="on">
      <label>${t('login_email')}<input name="email" type="email" inputmode="email" autocomplete="username" autocapitalize="none" required></label>
      <label>${t('login_pass')}<input name="password" type="password" autocomplete="current-password" required></label>
      ${S.loginErr ? `<div class="login-err" role="alert">${esc(S.loginErr)}</div>` : ''}
      <button class="big" ${S.busy ? 'disabled' : ''}>${S.busy ? t('loading') : t('login_btn')}</button>
    </form></div>`;
}
function header() {
  const m = mission(), tr = legTruck(m), sp = spentDh(), left = Math.round(advanceDh() - sp), day = dayInfo(), pend = pendingCount();
  const dossier = !m ? t('no_dossier') : S.me.missions.length > 1
    ? `<select id="missionSel">${S.me.missions.map((x) => `<option value="${esc(x._id)}" ${x._id === m._id ? 'selected' : ''}>${esc(x.ref)} · ${esc(x.client)}</option>`).join('')}</select>`
    : `${esc(m.ref)} · ${esc(m.client)}`;
  return `<div class="top">
    <div class="top-row"><div><div class="dossier">📁 ${dossier}</div><div class="sub">🚛 ${esc(tr?.immatriculation || '—')} · ${esc(S.me.employe.nom)}</div></div>
      <div class="top-btns"><button class="lang" data-c="toggleLang()">${S.lang === 'fr' ? 'عربي' : 'Français'}</button><button class="lang" data-c="logout()" aria-label="${t('logout')}" title="${t('logout')}">🚪</button></div></div>
    <div class="sync">${m?.leg ? `<span class="pill">${t('leg')} ${m.leg}/${m.legs}</span>` : ''}<span class="pill ${S.online ? 'ok' : 'wait'}">${S.online ? '●' : '○'} ${S.online ? t('net_on') : t('net_off')}</span><span class="pill ok">✔ ${sentToday()} ${t('sent')}</span>${pend ? `<span class="pill wait">⏳ ${pend} ${t('waiting')}</span>` : ''}</div>
    <div class="daybar">📅 ${t('day')} ${day.n} · ${t('since')} ${day.since}</div>${startedToday() ? '' : `<div class="remind" data-c="start('trip')">☀️ ${t('remind')}</div>`}
    ${advanceDh() || sp ? `<div class="balance"><span>${t('advance')}<br><b>${Math.round(advanceDh())} ${t('dh')}</b></span><span style="text-align:end">${t('spent')}<br><b>${Math.round(sp)} ${t('dh')}</b></span><span style="text-align:end">${t('left')}<br><b style="color:${left < 0 ? '#fca5a5' : '#86efac'}">${left} ${t('dh')}</b></span></div>` : ''}
  </div>`;
}
function home() {
  return header() + `<div class="home">
    <button class="tile t-trip" data-c="start('trip')"><span class="em">🚛</span>${t('trip')}<small>${t('trip_s')}</small></button>
    <button class="tile t-fuel" data-c="start('fuel')"><span class="em">⛽</span>${t('fuel')}<small>${t('fuel_s')}</small></button>
    <button class="tile t-cost" data-c="start('cost')"><span class="em">💶</span>${t('costs')}<small>${t('cost_s')}</small></button>
    <button class="tile t-check" data-c="go('check')"><span class="em">📷</span>${t('check')}<small>${t('check_s')}</small></button>
    <button class="tile t-rep" data-c="start('rapport')"><span class="em">📝</span>${t('rapport')}<small>${t('rap_s')}</small></button>
    <button class="tile t-sos" data-c="start('sos')"><span class="em">🆘</span>${t('sos')}<small>${t('sos_s')}</small></button>
    <div class="strip">
      <button class="mini" data-c="go('dossier')"><span>📁</span>${t('dos_title')}</button>
      <button class="mini" data-c="go('history')"><span>🕘</span>${t('hist_title')}</button>
      <button class="mini" data-c="go('office')"><span>📞</span>${t('office')}</button>
    </div>
  </div>`;
}
function wizard() {
  const w = WIZ[S.wiz.kind], steps = stepsOf(), total = steps.length + 1, i = S.wiz.i, d = S.wiz.d;
  let inner = '';
  const dots = `<div class="dots" style="--accent:${w.accent}">${Array.from({ length: total }, (_, n) => `<i class="${n <= i ? 'on' : ''}"></i>`).join('')}</div>`;
  const q = (s) => `<div class="q">${t(s.q)}${s.opt ? ` <small>(${t('optional')})</small>` : ''}</div>`;
  const pad = `<div class="pad">${['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'].map((k) => `<button data-c="key('${k}')">${k}</button>`).join('')}</div>`;
  if (i < steps.length) {
    const s = steps[i];
    if (s.type === 'choice') {
      inner = `<div class="q">${t(s.q)}</div><div class="choices ${s.cols === 3 ? '' : 'two'}" style="${s.cols === 3 ? 'grid-template-columns:repeat(3,1fr)' : ''}">` +
        s.opts.map(([v, em, l]) => `<button class="choice ${d[s.k] === v ? 'sel' : ''}" data-c="pick('${s.k}','${v}')"><span class="em">${em}</span>${t(l)}</button>`).join('') + '</div>';
    } else if (s.type === 'photo') {
      const has = d[s.k];
      inner = q(s) + `<button class="photo ${has ? 'has' : ''}" data-c="photo('${s.k}')">${has ? `<img src="${has}" alt=""><div style="padding:10px">${t('photo_ok')}</div>` : `<span class="em">📷</span>${t('take_photo')}`}</button>` +
        (has ? `<button class="retake" data-c="photo('${s.k}')">${t('retake')}</button><button class="big" data-c="next()">${t('next')}  ›</button>` : (s.opt ? `<button class="big" data-c="next()">${t('skip')}  ›</button>` : ''));
    } else if (s.type === 'text') {
      inner = q(s) + `<input id="txt" class="txt" type="text" maxlength="60" value="${esc(d[s.k] || '')}" placeholder="${t('type_here')}">
        <button id="txtNext" class="big" ${d[s.k] || s.opt ? '' : 'disabled'} data-c="next()">${t('next')}  ›</button>`;
    } else if (s.type === 'multi') {
      const sel = d[s.k] || [];
      inner = q(s) + '<div class="choices two">' + s.opts.map(([v, em, l]) => `<button class="choice ${sel.includes(v) ? 'sel' : ''}" data-c="tog('${s.k}','${v}')"><span class="em">${em}</span>${t(l)}</button>`).join('') + `</div><button class="big" ${sel.length ? '' : 'disabled'} data-c="next()">${t('next')}  ›</button>`;
    } else {
      const money = s.type === 'money';
      if (money && !S.wiz.curSel) S.wiz.curSel = s.cur(d);
      const c = S.wiz.curSel;
      inner = q(s) + (money ? `<div class="cur"><button class="${c === 'dh' ? 'on' : ''}" data-c="setCur('dh')">DH</button><button class="${c === 'eur' ? 'on' : ''}" data-c="setCur('eur')">€</button></div>` : '') +
        `<div class="display">${esc(S.wiz.tmp || '0')}<span>${money ? (c === 'eur' ? '€' : t('dh')) : t(s.unit)}</span></div>` + pad +
        `<button class="big" ${S.wiz.tmp && +S.wiz.tmp > 0 ? '' : 'disabled'} data-c="numDone('${s.k}',${money})">${t('next')}  ›</button>`;
    }
  } else {
    inner = `<div class="q">${t('confirm')}</div><div class="sum">${w.summary(d).map(([k, v]) => `<div><span>${t(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>
      <button class="big green" ${S.sending ? 'disabled' : ''} data-c="sendWiz()">✔ ${t('send')}</button>`;
  }
  return `<div class="bar"><button class="back" data-c="back()">←</button><h2>${t(w.title)}</h2></div>${dots}<div class="body" style="--accent:${w.accent}">${inner}</div><div class="pad-bottom"></div>`;
}
function checkScreen() {
  const items = [['cargo', '📦', 'ck_cargo'], ['seal', '🔒', 'ck_seal'], ['cmr', '📄', 'ck_cmr'], ['pack', '📋', 'ck_pack']];
  const left = items.filter(([k]) => !S.checks[k]).length;
  return sub(t('ck_title'), 'var(--check)', `<div class="q" style="font-size:18px;color:var(--mute)">${left ? `${t('ck_hint')} (${left} ${t('ck_left')})` : t('ck_done')}</div>
    <div class="checklist">${items.map(([k, em, l]) => `<button class="ck ${S.checks[k] ? 'done' : ''}" data-c="ckPhoto('${k}')">${S.checks[k] ? `<img src="${S.checks[k]}" alt="">` : `<span class="em">${em}</span>`}${t(l)}</button>`).join('')}</div>
    <button class="big" ${left || S.sending ? 'disabled' : ''} data-c="sendCheck()">✔ ${t('ck_send')}</button>`);
}
function successScreen() {
  const off = S.lastOffline;
  return `<div class="success ${off ? 'wait' : ''}"><div class="tick">${off ? '⏳' : '✔'}</div><h1>${off ? t('saved_off') : t('sent_ok')}</h1>${S.lastKind === 'sos' ? `<p>${off ? t('sos_off') : t('sos_ok')}</p>` : (off ? `<p>${t('saved_off2')}</p>` : '')}</div>`;
}
function dossierScreen() {
  const m = mission();
  if (!m) return sub('📁 ' + t('dos_title'), 'var(--trip)', `<div class="q" style="color:var(--mute)">${t('no_dossier')}</div>`);
  const tr = legTruck(m);
  const rows = [['dos_ref', `${esc(m.ref)} · ${esc(m.client)}`]];
  if (m.leg) rows.push(['dos_leg', `${m.leg}/${m.legs}`]);
  for (const x of m.trajets) rows.push(['dos_route', `${esc(x.depart)} → ${esc(x.arrivee)}${x.dateDepart ? ` · ${esc(x.dateDepart.split('-').reverse().join('/'))}` : ''}`]);
  rows.push(['dos_truck', esc(tr?.immatriculation || '—')]);
  if (m.trajets[0]?.remorque) rows.push(['dos_trailer', esc(m.trajets[0].remorque)]);
  if (m.avance) rows.push(['dos_advance', `${Math.round(m.avance)} ${t('dh')}`]);
  for (const o of m.autres) rows.push(['dos_other', `${t('leg')} ${o.leg} · ${esc(o.depart)} → ${esc(o.arrivee)}<br>${esc(o.chauffeur)}${o.truck ? ` · ${esc(o.truck)}` : ''}${o.tel ? `<br><a class="tel" href="tel:${telHref(o.tel)}">📞 ${esc(o.tel)}</a>` : ''}`]);
  return sub('📁 ' + t('dos_title'), 'var(--trip)', `<div class="sum dos">${rows.map(([k, v]) => `<div><span>${t(k)}</span><b>${v}</b></div>`).join('')}</div>`);
}
function officeScreen() {
  const b = S.me?.bureau || {}, tel = telHref(b.telephone);
  return sub('📞 ' + t('office'), '#0369a1', `${tel ? `<a class="big" href="tel:${tel}" style="background:#16a34a">📞 ${t('call_office')}<br><small>${esc(b.telephone)}</small></a>` : ''}<button class="big" data-c="start('msg')">💬 ${t('send_msg')}</button>`);
}

/* ---------- Historique : ce qui est parti, ce qui attend, ce qui a été refusé ---------- */
function serverLines(l) {
  const r = [];
  if (l.km) r.push(['k_km', `${l.km} ${t('km')}`]);
  if (l.litres) r.push(['k_litres', `${l.litres} L`]);
  if (l.action === 'frais') r.push(['k_amount', `${l.montant} ${l.data?.devise === 'eur' ? '€' : t('dh')}`]);
  if (l.note) r.push(['k_note', l.note]);
  return r.slice(0, 3);
}
function historyItems() {
  const known = new Set(), items = [];
  for (const e of mine()) {
    known.add(e.id); if (e.logId) known.add(e.logId);
    const srv = S.logs.find((l) => l.clientId === e.id || l._id === e.logId);
    items.push({ id: e.id, logId: e.logId, tk: titleKey(e.body), lines: e.lines, at: e.at, status: e.status, err: e.err, warn: e.warn, valide: !!srv?.valide, local: !e.logId });
  }
  for (const l of S.logs) if (!known.has(l._id) && !known.has(l.clientId)) items.push({ id: l._id, logId: l._id, tk: titleKey(l), lines: serverLines(l), at: Date.parse(l.createdAt), status: 'sent', err: '', warn: '', valide: !!l.valide, local: false });
  return items.sort((a, b) => b.at - a.at).slice(0, 60);
}
function historyScreen() {
  const now = Date.now();
  const items = historyItems().map((e) => {
    const canUndo = !e.valide && (e.status !== 'sent' || (now - e.at) / 60000 < CANCEL_MIN) && e.status !== 'error';
    const lines = e.lines.map(([k, v, tr]) => `${t(k)} : ${esc(tr ? t(v) : v)}`).join(' · ');
    const status = e.status === 'pending' ? `<div class="hi-s wait">⏳ ${t('waiting')}</div>` : e.status === 'error' ? `<div class="hi-s err">⚠ ${t('rejected')} : ${esc(e.err)}</div>` : `<div class="hi-s">✔ ${e.valide ? t('validated') : t('sent')}</div>`;
    let act = '';
    if (e.status === 'error') act = `<div class="hi-row"><button class="keep" data-c="retryEntry('${esc(e.id)}')">${t('retry')}</button><button class="go" data-c="delDo('${esc(e.id)}')">${t('discard')}</button></div>`;
    else if (canUndo) act = S.delId === e.id
      ? `<div class="q" style="font-size:17px;margin:0">${t('hist_sure')}</div><div class="hi-row"><button class="keep" data-c="askDel('')">${t('hist_keep')}</button><button class="go" data-c="delDo('${esc(e.id)}')">${t('hist_confirm')}</button></div>`
      : `<button class="hi-btn" data-c="askDel('${esc(e.id)}')">↩ ${t('hist_cancel')}</button>`;
    else act = `<div class="hi-s lock">🔒 ${t('hist_locked')}</div>`;
    return `<div class="hi"><div class="hi-top"><b>${t(e.tk)}</b><span>${fmtAt(e.at)}</span></div><div class="hi-l">${lines}</div>${e.warn ? `<div class="hi-s err">${esc(e.warn)}</div>` : ''}${status}${act}</div>`;
  }).join('');
  return sub('🕘 ' + t('hist_title'), 'var(--trip)', (S.msg ? `<div class="toast">${esc(S.msg)}</div>` : '') + (items || `<div class="q" style="color:var(--mute)">${t('hist_empty')}</div>`));
}
function askDel(id) { S.delId = id || null; render(); }
async function delDo(id) {
  const e = S.Q.find((x) => x.id === id); const logId = e ? e.logId : id;
  try {
    if (logId) await api(`/driver/logs/${logId}`, { method: 'DELETE' });
    if (e) { for (const k of e.photoKeys.slice(e.photosDone)) await photoDel(k); S.Q = S.Q.filter((x) => x.id !== id); saveQ(); }
    S.msg = t('hist_done'); S.delId = null;
    if (logId) await refreshData().catch(() => {});
  } catch (err) { S.msg = err.network ? t('hist_offline') : err.message; S.delId = null; }
  render();
}
function retryEntry(id) { const e = S.Q.find((x) => x.id === id); if (e) { e.status = 'pending'; e.err = ''; saveQ(); flush(); render(); } }

/* ---------- Rendu, événements, démarrage ---------- */
const H = { start, pick, tog, photo, next, key, setCur, numDone, back, sendWiz, ckPhoto, sendCheck, go, toggleLang, askDel, delDo, retryEntry, logout };
/** Les boutons portent data-c="fonction('arg',…)" : la politique de sécurité du serveur interdit les onclick en ligne et eval. */
function dispatch(code) {
  const m = /^(\w+)\((.*)\)$/.exec(code); if (!m || !H[m[1]]) return;
  const args = [...m[2].matchAll(/'([^']*)'|(-?\d+(?:\.\d+)?)|\b(true|false)\b/g)].map((a) => (a[1] !== undefined ? a[1] : a[2] !== undefined ? Number(a[2]) : a[3] === 'true'));
  H[m[1]](...args);
}
function render() {
  const app = $('#app'); document.documentElement.dir = S.lang === 'ar' ? 'rtl' : 'ltr'; document.documentElement.lang = S.lang;
  const screens = { boot: () => `<div class="success boot"><div class="tick">🚛</div><h1>${t('loading')}</h1></div>`, login: loginScreen, home, wiz: wizard, check: checkScreen, dossier: dossierScreen, history: historyScreen, office: officeScreen, ok: successScreen };
  app.innerHTML = (screens[S.screen] || home)();
}
async function boot() {
  try { S.demo = await isDemo(); } catch { S.demo = false; }
  // Serveur de démonstration (DRIVER_DEMO=1) : entrée directe comme « chauffeur démo », sans identifiants. Un serveur normal répond 404 et on garde l'écran de connexion.
  if (!S.demo && !store.get(K.token)) { try { const r = await api('/auth/driver-demo', { method: 'POST' }); if (r.token) store.set(K.token, r.token); } catch { /* connexion normale */ } }
  if (S.demo && !store.get(K.token)) store.set(K.token, 'demo');   // démo sans serveur : pas d'identifiants, on entre directement
  if (!store.get(K.token)) { S.screen = 'login'; return render(); }
  S.me = store.get(K.me); S.screen = S.me ? 'home' : 'boot'; render();
  try { await refreshData(); S.screen = 'home'; }
  catch (e) {
    if (e.status === 401 || e.status === 403) { await logout(true); return; }
    if (e.network && S.me) setOnline(false);
    else { S.screen = 'login'; S.loginErr = e.message; }
  }
  render(); flush();
}
const app = $('#app');
app.addEventListener('click', (e) => { const el = e.target.closest('[data-c]'); if (el && !el.disabled) dispatch(el.dataset.c); });
app.addEventListener('input', (e) => { if (e.target.id === 'txt') onText(e.target); });
app.addEventListener('change', (e) => { if (e.target.id === 'missionSel') pickMission(e.target.value); });
app.addEventListener('submit', (e) => { e.preventDefault(); if (e.target.id === 'loginForm') doLogin(e.target.email.value.trim(), e.target.password.value); });
window.addEventListener('online', () => { setOnline(true); flush(); });
window.addEventListener('offline', () => setOnline(false));
document.addEventListener('visibilitychange', () => { if (!document.hidden) ping(); });
setInterval(() => { if (store.get(K.token)) { if (pendingCount()) flush(); else if (!S.online) ping(); } }, 15000);
boot();
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {}));
