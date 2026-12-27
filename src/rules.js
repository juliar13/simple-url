/**
 * すべてのドメインに共通して削除するトラッキング・広告系クエリパラメータ
 * （完全一致、小文字で比較）
 */
export const GLOBAL_TRACKING_PARAMS = new Set([
  // Google Analytics / Google Ads / Search
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'utm_source_platform',
  'utm_creative_format',
  'utm_marketing_tactic',
  'utm_reader',
  'utm_name',
  'utm_pubreferrer',
  'utm_swu',
  'utm_viz_id',
  'utm_cid',
  '_ga',
  '_gl',
  '_gac',
  'gclid',
  'gclsrc',
  'dclid',
  'gbraid',
  'wbraid',
  'srsltid',

  // Meta (Facebook / Instagram / Threads)
  'fbclid',
  'fb_action_ids',
  'fb_action_types',
  'fb_source',
  'fb_ref',
  'igshid',
  'igsh',

  // Microsoft / Bing / LinkedIn
  'msclkid',
  'li_fat_id',
  'trk',
  'trkinfo',

  // X (Twitter) / TikTok / Pinterest / Reddit
  'twclid',
  'ttclid',
  'epik',
  'rdt_cid',

  // Yahoo / LINE / 日本の広告・計測系
  'yclid',
  'yj_r',
  'y_t',
  'ldtag_cl',
  'openexternalbrowser',

  // Email / Marketing Automation (Mailchimp, HubSpot, Marketo, Adobe, Klaviyo, Vero, Omeda, Braze)
  'mc_cid',
  'mc_eid',
  '_hsenc',
  '_hsmi',
  'hsctatracking',
  'mkt_tok',
  'vero_conv',
  'vero_id',
  'oly_enc_id',
  'oly_anon_id',
  '_ke',
  '_kx',
  's_kwcid',
  'ef_id',
  'icid',
  'ncid',
  'ocid',
  'sc_cid',
  'sc_channel',
  'sc_campaign',
  'sc_geo',
  'sc_country',
  'sc_outcome',
  'sc_content',
  'sc_medium',
  'wickedid',
  'rb_clickid',
  'irclickid',
  'irgwc',
  'ck_subscriber_id',
  'ref_src',
  'ref_url',
  'feature_source',
  'share_id',
  'spm',
  'scm',
  'algo_pvid',
  'algo_exp_id',
  'btsid',
  'ws_ab_test',

  // Yandex / Matomo / Piwik
  'ymclid',
  '_openstat',
  'frommarket',
]);

/**
 * すべてのドメインで前方一致により削除するパラメータプレフィックス（小文字で比較）
 */
export const GLOBAL_TRACKING_PREFIXES = [
  'utm_',
  'hsa_',
  'mtm_',
  'pk_',
  'piwik_',
  'matomo_',
  'ga_',
  'mc_',
  'ns_',
  'itm_',
  'at_',
];

/**
 * 特定ドメインでのみ削除するパラメータ定義
 * hostPatterns: ホスト名に一致する正規表現配列
 * params: 削除するパラメータ名（小文字）
 * prefixes: 削除するプレフィックス（小文字）
 */
export const DOMAIN_SPECIFIC_RULES = [
  {
    name: 'Amazon',
    hostPatterns: [/(^|\.)amazon\.(co\.jp|com|co\.uk|de|fr|it|es|ca|com\.au|in|sg|nl|se|pl|com\.br|com\.mx)$/i],
    params: [
      'ref',
      'ref_',
      'qid',
      'sr',
      'keywords',
      'sprefix',
      'crid',
      'dib',
      'dib_tag',
      'psc',
      'th',
      'tag',
      'linkcode',
      'linkid',
      'camp',
      'creative',
      'creativeasin',
      'ascsubtag',
      'content-id',
      'smid',
      'sp_csd',
      'dchild',
      'ie',
      '_encoding',
      'hvadid',
      'hvpos',
      'hvnetw',
      'hvrand',
      'hvpone',
      'hvptwo',
      'hvqmt',
      'hvdev',
      'hvdvcmdl',
      'hvlocint',
      'hvlocphy',
      'hvtargid',
      'hydadcr',
      'mcid',
    ],
    prefixes: ['pf_rd_', 'pd_rd_', 'hv'],
  },
  {
    name: 'YouTube',
    hostPatterns: [/(^|\.)youtube\.com$/i, /^youtu\.be$/i],
    params: ['si', 'feature', 'pp', 'ab_channel', 'embeds_referring_euri', 'source_ve_path'],
    prefixes: [],
  },
  {
    name: 'X (Twitter)',
    hostPatterns: [/(^|\.)(x\.com|twitter\.com)$/i],
    params: ['s', 't', 'cxt', 'cn', 'ref_src', 'ref_url'],
    prefixes: [],
  },
  {
    name: 'Spotify',
    hostPatterns: [/(^|\.)spotify\.com$/i],
    params: ['si', 'nd', 'dlsi', 'context', 'sp_cid'],
    prefixes: [],
  },
  {
    name: 'TikTok',
    hostPatterns: [/(^|\.)tiktok\.com$/i],
    params: ['_r', '_t', 'is_from_webapp', 'sender_device', 'sender_web_id', 'is_copy_url'],
    prefixes: [],
  },
  {
    name: 'Instagram',
    hostPatterns: [/(^|\.)instagram\.com$/i],
    params: ['igsh', 'igshid', 'img_index'],
    prefixes: [],
  },
  {
    name: 'Note / Qiita / Zenn / Hatena / Medium / Substack',
    hostPatterns: [
      /(^|\.)note\.com$/i,
      /(^|\.)qiita\.com$/i,
      /(^|\.)zenn\.dev$/i,
      /(^|\.)hatena(blog|diary)\.(com|jp|ne\.jp)$/i,
      /(^|\.)medium\.com$/i,
      /(^|\.)substack\.com$/i,
    ],
    params: ['source', 'gi', 'r', 's', 'triedredirect', 'publication_id', 'post_id', 'isFreemail'],
    prefixes: [],
  },
  {
    name: 'Rakuten',
    hostPatterns: [/(^|\.)rakuten\.co\.jp$/i],
    params: ['scid', 'sc2id', 'iasid', 'rtg', 's-id', 'l-id', 'l2-id', 'rafcid'],
    prefixes: ['af_'],
  },
  {
    name: 'Yahoo Japan',
    hostPatterns: [/(^|\.)yahoo\.co\.jp$/i],
    params: ['source', 'source_detail', 'cpt_n', 'cpt_m', 'cpt_s', 'cpt_c', 'b', 'sc_i'],
    prefixes: [],
  },
  {
    name: 'GitHub',
    hostPatterns: [/(^|\.)github\.com$/i],
    params: ['email_source', 'email_token'],
    prefixes: [],
  },
  {
    name: 'Google Search / News',
    hostPatterns: [/(^|\.)google\.(com|co\.jp|co\.uk|de|fr)$/i],
    params: ['sca_esv', 'sxsrf', 'source', 'ei', 'ved', 'uact', 'oq', 'gs_lp', 'sclient', 'rlz', 'bih', 'biw', 'dpr', 'aqs', 'sourceid'],
    prefixes: ['gs_'],
  },
];

/**
 * デフォルト設定
 */
export const DEFAULT_SETTINGS = {
  autoCopyOnPopup: true,
  preferCanonical: false,
  stripHash: false,
  normalizeAmazon: true,
  showToast: true,
  customRemoveParams: [],
  allowlistParams: [],
};
