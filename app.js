const cfg = window.APP_CONFIG;
const $ = id => document.getElementById(id);
const app = $("app"), grid = $("grid"), auditBody = $("logTable").tBodies[0];
const MONTH = /^\d{4}-(?:0[1-9]|1[0-2])$/;
const paths = {
  cards: "/rest/v1/ui_cards?select=card_id,position,html&order=position.asc,card_id.asc",
  panels: "/rest/v1/ui_panels?select=panel_id,html",
  actions: "/rest/v1/user_actions?select=card_id,action",
  team: "/rest/v1/rpc/get_team_actions",
  action: "/rest/v1/rpc/set_action",
  audit: "/rest/v1/admin_action_log?select=*&order=created_at.desc&limit=500"
};
const actionLabels = { like: "좋아요", hide: "숨김" };
const actorLabels = { like: "좋아요 누른 사람", hide: "숨긴 사람" };
let session = null, refreshTimer, auditVersion = 0;
let cards = new Map(), panels = [], groupCounts = new Map();
let myActions = new Map(), teamActions = null, pendingActions = new Map();
let openPopover = null, popoverPinned = false;
const initialFilters = () => ({ cat: 'all', year: 'all', month: 'all', sortKeys: ['comments'], flags: new Set(), priceMin: null, priceMax: null });
let state = initialFilters();
const expandedGroups = new Set();

// 비슷한 상품 그룹: 조사된 카드 코드는 명시 매핑, 새 카드는 상품명 키워드로 자동 분류
const SIMILAR_MAP = {"가열식 가습기": "DUPJrJYk0rv DUb3pUYEr_G DUiP85OEQCm Dg7ap08TdgO DhAgeL0H8kw DgxWYKSywSi Dg6OW6gGvvk DhAcFEASKnD Dg80wiIEl3_ DgoHVc_zfOJ Dgd55V1mECW DgycjHtlAe8 DgtjvjeT54K Dg-Gr_hzDyf Dg_X7I6GFn3 DgZkpRcxI05 DgbTdCbn4Qo DgoafyWCFMc DgbQBUHtOUM Dg-k7qhhUga DgkJ48eTK46 DgunRlJzX-6 DhB84JGE3m7 DgoMtfzIxUc DgcOK0PE24t", "토스터/오븐/전자레인지/그릴": "DUPTBX8iTUE DU4Urc9k5oe DVDggdxEwx2 DVQUT7jiWYF DVzuVLXiex_ DWGUNJDiQvk DWf30R-idnL DWkk6jLE4fd DW2oAA7ieUZ DW1J1XKiT_N DXDeVq8GFgD DXQPlefB2KI DXWAQQNieiR Dgth8uvE9KL DhJmgQfTbhp", "프라이팬/웍/그릴팬": "DUPFp9EEqkj DUPgHEVEkEf DUQJN5QkvKv DUQHDucElpP DUS-Lgskn0v DUUYUmsE0U9 DUUYcgckipb DUZYAazk4Dw DUfp8SIkybe DUhQ7GIAYSx DUjvRVzEt9R DU4VKmvk0nu DVFLtBPE-rU DVGVHMWD9pp DVQoELHEo0X DVYNQhgiVlT DVpRikGkndK DVuZWY0ksNY DVuZB72k8Vp DVugLDhE_Zc DV2aRGzkrOp DV-kT3qkmdP DWDUCWMEh3M DWScs85EvMw DWfLBWME-o0 DWqJ9hIS5TT DWsFdq2gZge DWz7x_4AZsA DW3s9rUEs8G DW85bqUEqrK DXF32Q_k9fL DXIg-wjkzTw DXLOcLHkhUn DXNoXzXj1eR DXdF5u0kwAX DXvT-EevAkN DXxt1e4GWkR DhBuZ29ku-B Dg_fK1iEkW9 Dgl9M7IH2d2 DgoM2APEzvB Dg6ORcuE1HY DgmzqANSzSg DggdsTLk6WJ Dg4ZPm7RWAI DgjVHA0ox3G Dg7dVKrNiMK DhMAE3gE5AQ DhK2nRPFD-Q", "그릇/식기/접시": "DUPAWUvEyzH DUVjvnDE_8O DUhry5YkUkU DUuBa1VknGt DU9efDEEmWE DU9dazeiU1S DVZxk7QEhVY DVe8YW8k4c8 DVhhVXZEnE1 DVfumFhkjtT DVmmFJUE5de DVpPt3OkiK4 DVpPi_1Exjm DV7RSmGE6Mq DV7V9-Nkzl3 DWP2SZCEzmZ DWVHADaEzWT DWXyr98CUWd DWXjcEoDz_2 DWYBhbeStqy DWfTYJxE17m DWqsXNvE519 DXDQoYQk8mp DXIg7Sok9q_ DXIhMlHmb2A DXLCiLSkdLe DXNu1FpkvaA DXYnLHLGbES DXah-FiiCVs DXdEfC8D9Xx DXp3mD4E-x- DXqAPEKE5nh DXp-yfKDTBi Dg7d3W1E4fk Dg41FsUFCHb Dg93xTbE0tq DgxNg_dpdeP DhBwtJdRP29 Dg_VtRynwRG DgeWVCAvr6b Dg2JdJgvRwP DgwI7-win9v DgZjmimkhKI DhHvfewmayD DhKyf1cozl3", "조리도구 세트": "DUPDoROE8m- DUo3tilExgT DUnIh0TEUFZ DU4wEVoElRF DVFKwRQkwBk DVP7RiSEvUQ DVUpbVdk9Kb DVc6EtJEq59 DVpJeBDkgAS DV2IiB1kgle DV7TFF4klhv DWAaMmeArJh DWU19rsAXS9 DW32tK6jyBi DW8IYO6EXc_ DW-c9iAEvDE DXDSlI2k9RX DXiNuAbhRqW Dg5LFRdmDyU Dg6OQU1k4mL Dgv7KCgGcO- DhB8Y9BkjMk DgygAQAkuH1 Dg2os_filIC Dgbbnz3E2Mc", "매트리스커버/토퍼/패드": "DUNgqwKiRKx DVxPrk-EaVt DWNOCGUEpUa DWNS7ezExsb DWoZLxgj0-u DWqOws2EWdk DW5BAaWEVfY DXDUtumj650 DXX80IUEl1f DXdGasMEn_J DXbqEomgYxY DXvyWUVgXYh DgjEgaNE6rX Dg6JAOZk3Su DgkdP5guuJi Dg9qJj-DAfl DhFKqItFPfg", "인덕션/전기레인지": "DUPH7GFkgVO DUhIOW3kmb0 DUnPDzHieXN Dg86N-ruedE DgwvEYSydLr DhKURJMzsKS", "이불/침구/베개": "DUPHmcOkq3g DU61CTyk33c DU9eRhvElhO DVHvhjBEmN6 DVH5g6YE6Gg DVI47xSCUmq DVacQnTGW0b DVr0ZG-j2ng DVveAVLk8Hx DWNaAPSj4nY DWf20uRibtY DWjAhGJgT1H DWqwQDWgSkx DWunXyPkwX9 DWxLw45D6Y4 DWxWUQok9Fq DXCTfiygQWw DXK_Is8jxgm DXWeWtlElZx DXeXuKmD2MR DXnYsCaEyM_ Dg8uUIikoXq DgmyC1YH171 DgjDKmWkoYd Dgqqumdk3Nb DhCEuIuO8-J DgjUGUrCCO9 DgwyGCXlHa3 DgbU-skk9i4 DhJmi6ltGQb", "커피머신/커피용품": "DUPA_vJkiJL DUQf20dkgC9 DUjuBdCkwVB DVXD43sEltU DVYm6mok2yF DWBEKBfFLdO DWSjUeIE6jC DWUzgQEk2gv DWpgzD-EhqL DXmRIFbknYf Dg_e06zB8Be Dg6OC-CGBz0 Dg_Uch-E3D1 DgrjxuGIAka Dgj61LPCFdT Dgv3B8OI_zj DhILg1YSuHc", "롤팬/자동회전 조리기": "DUO7WczE8tB DUNdckZES_s DUUh7RzkXI7 DUuF1tkk-m_ DUuF4n5EmMf DUxBv-HktcN DVNCIuIj6X1 DVLdnjhDyBc DVN8YY-ExnJ DVPembXE8Jg DVTVgLpj8jk DVioC1AkUCJ DVtAEywkZ6z DWBZXy6kg18 DWGzY6Sj-SN DWfL98pE0wA DWnhHLhDa27 DWsWrEhkh6R DWqgSo4Ebi3 DW2y8fzEZiZ DW1Blk8E1dP DXEBfm8iS_m DXJX8Jrj5r5 DXNq1QVkzEM DXQzF8zkSin DXaU7cZEk27 DXqBRyHjwoy DXqHHTOj6x- DghndXVEr7R Dg1A7eFTLV8 DgpbtCEpE-w DgbLoTST6G3 DgdR9IUyMLK DgZ-4AhsORB DgupK05zbjC Dgh-FGqN19B DhFFeqCSLxJ DhK0dyrPd5p", "압력솥/밥솥": "DUNWabxACja DUkKRJ2kfX2 DVpRSlAEkCC DVuUuGBk2zF DVytW2bk1d7 DV4mVsAEnVe DV-YbiQktjk DWAbKARk0Bz DWfLgdMk1c- DWnCVyCE3kj DW6JFNFEsnS DXVYHb_ErwO DXTv3tpEcyg DXnX1qcEwkN DXpyxfQAax6 DhAjaLrlHck Dg2JZgaGbF0 DgkWLAVksCV DgzoGmmyAoK Dg8yXtLk7Hv Dgln_6GAIgx DgmpP38q8BY DhCfB2vkU94 DhCL3W6zhQg Dg6OTbsmD2Z", "전동 그라인더": "DUQaTpKky3S DURoSVakmIb DUhRtInkyy2 DVK4iR8kufe DVz-YFeEre- DV0PoPYkpGn DV7RDv9kz1j DWkbr0ik8-l DWm9LU5kzsm DW2qXH9k47d DW-Vc3DiaN5 DXk6tz3E3a- DXp_0l7iGEa Dgv9upGlH9A DgcImvDmBor DgbOyg5E5nq Dgu9VPnkSXn DhIYqOCmRP4", "믹서/블렌더/초퍼/다지기": "DUPH32Yk8cz DURpVFnE_cH DUTHfvGEbI0 DUWvnM1itsg DUcbYUAkXae DUqKO7-EaDv DU2qnLNkR7m DVIM21zEptU DVfe6Ufkqcs DVgjbHJkl_a DVpMD0NE3hj DVw-9ovkufO DVxYJNCEQ6W DWYDBUTDwWr DWq2vCrDTi1 DWyKj8PSBgr DW7vF2ok9i9 DXaimmnkw8e DXnh3gPkmAC DXt6AyqFAIx Dgqxjt8ztTo DgcoiMKS3g0 Dg6ORuNEg90 DhFlD3mSIPU DhKADJcG0u3 DhJx_evtXwB", "이동식TV/모니터": "DUQZfGej1fW DUmTph6EoyZ DUreM9NEg6g DWmuwZxzIwA DWsZeRIEj7t DgeBpV2kirq Dgv43b_kpn5", "캐리어": "DUR54LNieS8 DUUROQ0E3EN DUSzgyRE_KK DUW1LCKE6q5 DUZhZsIE3pt DUiZMdvkqLH DUuiS_TEmQn DU__jpFEwnS DVIanMKjxn- DVGtIYhkjoz DVOQppLkbJL DVdqOBLiaRE DVw5NUekufb DV7ixzPicr9 DV-fRMDE8Ln DWaFlYSkkpa DWnmR2dElLt DW-M2n3Bt5d DXEWWzvCZ2O DXEbu97if-K DXKApRKCZ1w DXabu5rkl7I DXY6FbODwgd DXiRBSAEkpB DXqzL6pEclW DgwU_8dx_oH Dg55zwmDHkT Dg6-heGySrl Dg4smA2FLV0 DgbUv25mYYO Dge4mfwJPb4 DhEf55CtYoA", "액자/인테리어소품": "DURlThSk4Ee DUrcP7lEymR DWfaQkvE0ri DXNrCBAE0lK DXZDcbAFBKc DXqC4v8Hzkk DhImrJhI5lm", "스팀/물걸레 청소기·밀대": "DURv3VEEtvh DVHyoEuExNA DVhc2NUE0qt DVpyE_bERyb DVpMCM8EqP5 DVrz8omk3x0 DVzi6GYk7cI DV7H9mOgY5_ DV90fS4AV4s DWFcg93kpNf DWKuCfFEwCq DWPqlETysFb DWScb9AkiIt DWVBZfKzjB4 DWfVlZmkzb5 DW-3LTZmRlP DXsfC4ijxCS Dg6RF_lmHe- DgquKRNo2H- DgjsZ8gGWa_ DhIdQK_g8s6", "욕실 환풍기": "DURffj2E5EP DV2D6eLgSSY Dg_zaG1kmNF DhJpurtTSUJ", "에어프라이어": "DUQKwDxkjLn DUekHbLk98e DU6rtGZkmNy DU9j2lBkkl9 DVFOYoFkmyR DVFU4AYkqAe DVGIM_tEczh DVSm9VpEkZl DVWKIMfEqDB DVcXu7MEqmD DWKwNc1EjHt DWJdBbBk-6_ DWL5FAZEyVF DWYqrFbhW46 DWdSDhgjEMx DWnCP4QEs03 DWp1b4mD1JI DW2ffNjEz6z DXWCSv3mbOC DXfsQALk4lu DXxtwNUEhyU Dgytpg7E5bl Dg_VzEmzInK Dg6JhWjI6td DgoAzjnE12T Dg7Sca3y-QM Dg9MFu_u72g Dg9vP3_yxNB Dgbo7AhnR6g DgcnJ7fkWYR Dgg6zToRhiJ DhIWk2bzADY DhKQHZeysEy", "주방·생활 수납/선반/서랍": "DUQMloNEXJj DUhDXFyE4UN DUfsjbOEmk0 DUpaKvMEXVL DUxq_Jak0Tl DU65JOsEy-4 DVQS1bqkgNX DVr0804EzjQ DVxnSi7k1Bt DV9zQiXEnPw DWfUXsak2RH DWnlHOty2Nh DWv5AndtNpC DXS0SmWmU45 DXVsX8PmICd DXVIALRE1gO DXacyLvSWoY DXltBA-FLdO DXmQ7Zek6Xe DXqA4hBkrVX DXp_uOeGQKf DhB8KjSiCgT Dg1-cUmxDOX Dg59KxFTa5r Dg82ouVEobQ DhABKnHv3K7 DhAk4CZhgxe Dg6LkIdkhXj Dg8tvdQErLe DgoQfDMGBt_ DgoFVZbErjY DhB89kfkr2b Dg7XD2hEyXO Dg_pwb8u6np DhApBLCyKRI DgjscWxsRNY DhFq_Lfxzfe", "수건/타월": "DUU2rYPiSvu DUwz-ATEXLd DUzLFMqkiph DU7ipsPk9DA DU9an_JE1CL DVFLsOgEzii DWC_7-nkicK DWV1RaYgLYp DWfv3hiyzQG DW5DOTtE5pf DXCAa1GkxMM DXVUynaj2i9 Dg9lsgbJAsN Dg_YBwBEqdb DhAOcXSIY5e Dg9-nc1o-97 DgmRNDgE4Lz DghHjC0lEaw DhB8wu6FRiv DhLHFEbOEo9", "가구(소파/의자/테이블)": "DUUSXHxksPC DUUT_axgd3W DUhMt7dEh4b DU4SPHzkqB0 DVaBOo3kvev DVe7cjWEpwp DVqVZwkifgF DVrxjV8AeI7 DWAa8bwEl4p DWYxefUgcUf DWlpk5bAZpG DWxYHjICeY3 DXDXQxVk00d DXF88-rAbwa DXbfmwZjufp DXslGejkqkM Dg9HtcfFNIn DgliyZKS4Ri Dgm1Eh1GNq3 DgfKRWkyiDi Dgh4_fKmpKt DhCvyqLEuYY Dg_U9axkugr DgZ9-6dHQW8 Dgd5pipHS1P DhCsTrkMPrV DhEc_5dkqaI", "러그/바닥매트": "DUS9oqUE27x DUW30sIEopC DUhysbME9dv DVAEPJjk-vC DVxE-ZIE7kS DWJUghJD8wu DWP4OoUEyJ8 DXbL5-uvOzK DXcFt_DkRtC DXxm4X3DzR6 Dg7WoeqTsTP DgyguZMCH8Z Dgd5pH6veOW DgmcOg5EpNg Dg2N6yfEr2Y Dg6OVRFGCke Dg6K9EpF99Y Dg2N9DROZ4E DgccrQVIx3- DhC3Vk0owTx DhFzFs2Iyi8 DhFReeFTCad DhKbfF6R2gf", "음식물처리기": "DUW1jCVEzVS DUdSQhjk2HX DUhIXVkk5LL DUsf99Sibw0 DU2LWQ-Epe_ DVe62nMD-zi DVpN-DtE7Jy DVu8AQfEhjn DV0FN9xkm0d DV-HRRUCRku DWH6g03k-y- DWP-XkjEvrz DWiAFQgGGcj DXA-sOVCZPL DXQPkMTEqfP DXX80dkic71 DXfr4iUiQjE Dg92nWllJYb Dg_9rHfye73 DhB7Ic5kmGc Dgjqn-xmq_C DgoY5NBPoHe Dgq_RgtIHa- Dgpv8npEzSo", "프린터/복합기": "DUXFx4xEpho DV54NihCQEj DgrqI3yI3Qq Dgyb9dES3wy DgjDL0HE5_E DhCS0o7kY72 Dgd2tbko1BW Dgq3rXrJudU Dgd5zeqPp9T DhIVCx1J2gO", "저압냄비": "DUb_9f_E184 DVHqlTrDyFG DV2pakpEVp1 DWNNrv-k4fi DWVBM0UkkkQ DWh4sZPAfqs DWxVQcykyjx DWzzgj6k6Nw DXDYYl4GOMa DXGloE2mS2R DXMCf3QFDoy DhB8PCZjDmj Dg1MQcWm4IP Dg_NkSlSlSu Dg_dhu5CC5G Dg_X-x2D3Gz Dg8yd95mwQE DgrYsIuI_BN DgtVSB3hjSZ DgxDM49RulZ DgpVPi2PQY1 Dg7MVPYMIjc", "청소기(기타)": "DUb_9eYkg0y DVdA9emE6JQ DWbTgW_kxy0 DW2gHb2E7bt DXvD6DzgZ51 Dg_eItHmCkG DgxQ7bgGnVo Dg7p0EWk9dl DguNH5eTpQA Dg3iodokitq", "싱크볼": "DUan3USkoD9 DUjww9jkxZh DUnbxkPkgZ8 DUwYL9-Eyoi DU4WdKAgRiH DVLCGK7CWhS DVkGIg2EvxA DV3P9vaicZd DV7NyIogXIL DXmiaSDknsJ DgdzANJk5kQ DghqbhyyoIt Dg6NtxcEkM2 DhKv0lLssiN", "히터/온풍기": "DUb3MzVEuki DUkstzoksC8 Dg8xWwQkmsi Dg_X85yEntd Dg6fc8OEZI3 DggY_OWpnTO DgtJJ5tkpD_ Dgv76G4Ent3 Dgod5L2kXJz Dgm93QPEse3 Dglr2ZUk0yA DgsN8NXEspx DguqM3PFAlt Dgt_g89GX6U DgmKQFRpWwv Dgmw1DjSuqF DgtXfz7I2Yg Dgb-Cd1lNik Dgjc_FpT4Nz DgrYgiiTxT6 DgzwLjuy4_c DgZum7bGExh DgycJRzkplx DgfFGytEpqJ DgtVQ8go6Av DgdsCrIiKlG DghHlBQzw-P DgzmVw-kbpS DhFf6_BSzt1 DhKZ8fEHVh1", "핫팩": "DUdU7HkDy5U DgtPiSCusjC Dge-OGdEqCx DgosxFjExvr", "칼/칼갈이/가위": "DUhNu1Ziv64 DVGKdYsDhK8 DWplHY5E31m DXp_b5eEv2H DgaA0bbStZY DhJxXp0kya5", "전기/탄소/온열매트": "DUg43q7E747 Dg4ZNDvPs8z DgeAvfUlKfL DgsUX5_pnAo DhBp4Ulh8F4 DgZ0uTRGZ44 DggaEg_Eo-t DgcKSvYyyIV Dgfczh0GNMS Dg5-fxsk-EM DgaCZ0ptb7_ DhJoxzbksyN", "커튼/블라인드": "DUhGBlIkUAl DVXmV8nk3ep DW42p4RiRFF DXdEDRREaGf", "밀폐/보관/정리용기": "DUhQUqZieFT DUr4KcHEflw DUse7AqCdRZ DU63GoSEx3f DU8DBKzkTJ- DVC_DaDjxQ6 DVFMSJUkpjS DVFPpcwk8o2 DVpPWzHkgO_ DVpQaDXE4ML DV7QvALEmKJ DWCylIukuu1 DWN1TL2kSz5 DWVcw-PkfsV DWfn0buCdNa DWoKDJ6gbXw DWxr0ofka0g DWzz52xk8Sy DW2cyUUD6Da DXDP-H8D_Cb DXF8XyDkn3t DXIdYuyn_7X DXLD6RgiTtt Dg35jxlgBDf DgubBwYjim9 DhB8anMDiZk DhAAZpWzfhK DgaCZF1mdBb Dgz4o1xyyn2 DguT2WuSMj_ Dgq4eOSQ5Ls DhH77tcOAev", "로봇청소기": "DUhI3uWkw8O DU9bL6TkmZJ DWz7cg9En8O DXF2h9ajyU- Dg9dxKdzBOM Dg7TCaKGdZR", "냄비/쿡웨어 세트": "DUhJj1lk9AD DUhJdq3EiH6 DUkXgzNE4jb DUmTD06EoYr DU495FNk98a DU7byFBEhck DU-wr5JkV6m DVFJPUqkwl6 DVFLGTMEiI_ DVIQmzHCbGU DVKxoeVkT8V DVVLwW1j5E1 DVXprmVDW2A DVX3YBVkgJZ DVczMTnEhlD DVceifZE0zY DVflywdk0H_ DVe9TzWk9Wg DVgjNRGjwN_ DVkvUnEk9mm DVryk95E7VU DVryAstErbe DVuZQzvEhkv DVu7s_tkvSC DVw2BUik5hM DVxggSQkps6 DVxA3kQAUNR DV7N2GzkdVs DV7s1dYCYRq DV92E61k_C- DV94orygaTm DWAZ_t2E78I DWC8tIHEz6z DWNnwWkkzZi DWP3MMEgQ5r DWS-zI4yPek DWXfkYiEt8B DWbinPUD_Gm DWkc1AsEg-9 DWkXnCPE6Ek DWk5dSLSzWY DWz4QhcEsBD DW0BjWGkarp DXF5v-Oj9i5 DXFkUHFk4A- DXEcoBPE8kv DXNrGdLj68a DXaivysmeIn DXeI_5OFKI4 DXdwvk3FfXS DXk2gi-ze16 DXvI1tEk84W DXxuF_mk6WX Dg_lrHGmfcJ Dg-Ug-uh_U5 Dg7aBEzmDTf Dg1BUnXhuwe Dg1xpdtJNMF DgoNDYxE4Q6 DgbhI9kBUxo Dgr4R7ITJBg DgyfUdDEweA Dg7akB2yScZ Dgeiyd8IDkQ DgbwPK3GPDw DhAc80jSN4_ Dgb-CsfNqXI DhFPmJyMmv6", "세제/캡슐세제": "DUhLg3OkpQA DVFoGjjElqM DgcaeUiTxXb Dg-PP-Ykm_r", "도마/커팅보드": "DUhHpYok0Xx DVITxc2kpOp DVZw7XVE98H DVsW6uVCQkg DV7RTsJEzpF DV-MJdHksdp DWNZnJ3mO7m DWOGiQMkgEF DWfRZlSEye0 DWkeE5iEsl1 DW812Fwj7pf DXIe-bQk_DA DXdJaxJlC6v DXfldnqkpok DXfsTAGGUJh DXnVJj4E437 DXtNck_maLP Dgv0oxmk967 Dg6VOHVPej2 DgwrM68mcAG Dgv8EG-lLSP Dg62HT4EszG Dg6OHa2E-ME", "홈캠/스마트홈": "DUjuTWCkgv5 DVcSB27ko-u DVzwplElFCY DW5HadvE5HS", "욕실용품": "DUmZY9Pk-Hh DWRSIbqk2i_ DWjOKXnkWb9 DXdUUOUCft8 DhB6wMdH7zT DgzbMp9giES DhB5cfrk-RO DgqrwkGvE_o DgtW1lbkocy", "롤링카트/쇼핑카트": "DUkoAwKj3zB DVYs43lEqFN DVbPOq_kc8Z DVuZy7yE9Ic DV0r9hRk5m- DWFmM9zExFh DWNBZoAk8zz DWd4jpbgchp DWkdqm8E4We DWnDDvtmCfS DW2pyYFFIsv DW5EdAxEkr8 DXX7ooDE2D2 Dg4Vfz3lKQV", "침구청소기": "DUphD-tE1sb DVXwli3gjdp DWaGiDjkzNw DWtTjk-Eptp DW7pMoVjhWT DgwkTQLGS0l", "휴지통/쓰레기통": "DUrcl3SkvXA DVPclTCEojc DWGz_k0SI0q DWP9W-bEyQL DWUwHf8k9tV DWi9TgrEz6I DW7rS5nEsDW DXGRAqnkq-X DXVUfxvktix DXahkj1E6ZY DXeOcZ5Tdny DXxp24Vknu4 Dg7JC0Dn2Se Dg_sik0FGnR DhAsqt2S1fb Dgbeqwbn3jU Dgo1837E2vc Dg0EXYFuIHG Dg8vzhfn_aD Dg7cEbDtmEB", "무선청소기": "DUz1b6pEavm DU9j0aIk6hf DU9t-yWE1cp DVDKWA1k3Ok DVNkJxak61B DVcUWlhEq-p DWJJgvRE8FV DWSby44D8zE DWkdZDLE6C3 DXdtJDBkbcl DhAuGlyBlGg Dg6Fi8LzVcw Dg_c0JwSxcQ DgnG_-vS5gW Dg92s9SzCXm DhIXycjCWyx", "빨래/세탁바구니": "DU2xJ8MFV0O DVM6-TFk6C5 DVpPypQkmO6 DV91XQGk4cu DWIrsL9ARR8 DWP0_TyD0Iw DWXqcIIEvTi DXF3j11E05K Dgw_0slE4Ew DgbO15Dn5VT DgpsO7dyuQH DgggfBnkrwm DgjdyCPocaG", "거울/조명/램프": "DU4UoGikzmW DVQCLd3khjc DWxcK3Tkh3S DXnarBmE-kM Dgd252rn8ug", "드라이기/헤어기기": "DU95trrEvp8 DVFM7qmEzVH DWBEI-TE6-n DhAumyPTUru Dgcud1-kljB DgqzAPXCLN3 DgglQrJhi96 DhEcxdhk0-0 DhJ_uvlFErI", "텀블러/물병/컵/보온병": "DVBZ_DiEpya DVGGiuRAeeB DWxNMuCkrI_ DXGiFY_jI8f DXp70Ezk9vW Dgy0lRsmNJZ Dgv9SaCALI0 DgoMus1kxZf", "선풍기/서큘레이터/실링팬": "DVDRBm0E-0x DWLQaiLSngZ DWm_b8zked8 DW2pCJEiTDB DXJKZkqmSgT DXN4eWfkV3G DXWWQ-GEh3Y DXapnnLk_6F DXfuXynEgzr DXnXyGAk_h_ DXrFTrjkppm DXskP4AzLVO DXsggzpk97a DXxyEnjH8m- DXv9e29EbJc DgcUPRhthuF DgcYrXSM94l", "냉장고/김치냉장고": "DVHwO28k1tk DXL4nAMCcPE DgcenqwEpdD Dg_VvSwoy5b Dg4SyUNBDhD DhHlL7ZA3q6", "스팀다리미/다리미/의류관리": "DVM_PUdk10W DVW9A4kE2JO DWcvjEWEkOv Dg9cX_CxLkB Dgulb1wzLwd DgcnOgdmdzn", "탈취제/방향제/향": "DVYaBajkXtA Dg8wav0E0E2 Dg_9RnxkxZn DgeLc5lT-jV DhCAvIRNOn8", "커트러리/수저": "DVfaNvIk3zb DVpOBpcgT1- DVu02ePCauJ DW49l4rE_D6 DW_fV79S1kF Dg3-I-FFBY0 Dg8uJ6KEx6Y DgoNLAsE4i4", "전기포트/주전자": "DVkuZRXj7PE DV7H1qGEvPq DWlApb6gZ1m DXIhC5YEqlL", "에어건/청소기기": "DVyEDD9iWNy DV7ztChkiQt DWXmAbEE1Xv DWnJpP5Ek1K DgbU3xcgD8_", "지퍼백/진공포장/압축팩": "DV4sjAVEhUJ Dg95Q6FlGPt", "수세미/행주/장갑": "DWVjnVvkdhx", "제습기/공기청정기": "DXCPL0kCYDK DXqJAfPieY9 DhAcnufmQxR Dg3zTzgTS51", "가방/파우치": "DXDV4Qiykf9", "마사지기/안마의자": "DXZSvd4iQvb DXfpWyXklce", "분리수거함": "DXahPSPk8lm Dgzre_vlJnp DhIOzOOTyEG DhHFphjI6PU", "옷걸이": "Dg1Sd7rCt7s", "가습기(기타)": "Dg-GQEiTHO2 Dg-MFFKDvlR DgbeFJuH4vg Dg_XgENn4rV Dg8zWg5TfjQ DgZssgkSY5D Dgl7ZtHkolk Dg9KnQhoHzx Dg_xdkqE5p1 Dggd-q8kjFa DgujBnnFGuO Dgn4MNDBBMF Dgqqxujk6yq Dgdysfvkpv4 Dg3tn0JktRq DgtLIWAo8cn Dgi6MeMSgad Dg6GMhymL_4 Dg-aFqJAJP6 Dglu0mXPlSk DglZEsek3B9", "정수기/연수기": "DgzhmrrIym0 DhIOBMrSGG8", "식기건조대/싱크정리": "Dg33Q1SmeFe", "트리/시즌소품": "DgZjIyEDxF5 DgudTsghO4z DgvoSepBEsK DgwkUyqIKHk DgeAZVAEqQh Dgd_JC2pojj DgaWuusiXUe", "세탁기/건조기": "DhB6Z4covr4", "커버(기타)": "Dg1GjnwICKZ"};
const SIMILAR_BY_CODE = new Map();
for (const [name, codes] of Object.entries(SIMILAR_MAP)) for (const code of codes.split(' ')) SIMILAR_BY_CODE.set(code, name);
const SIMILAR_RULES = [
  ['롤팬/자동회전 조리기', /롤팬|자동회전/], ['저압냄비', /저압냄비/], ['압력솥/밥솥', /압력솥|밥솥/],
  ['에어프라이어', /에어프라이어/], ['캐리어', /캐리어/], ['프린터/복합기', /프린터|복합기/],
  ['가열식 가습기', /가열식\s*가습기/], ['가습기(기타)', /가습기/], ['음식물처리기', /음식물처리기/],
  ['매트리스커버/토퍼/패드', /매트리스\s*(커버|패드)|토퍼/], ['전기/탄소/온열매트', /탄소매트|전기매트|온열매트|전기요|전기담요/],
  ['담요·블랭킷', /블랭킷|담요/], ['러그/바닥매트', /러그|바닥매트|시공\s*매트|테이블매트/], ['이불/침구/베개', /이불|침구|베개/],
  ['히터/온풍기', /히터|온풍기/], ['선풍기/서큘레이터/실링팬', /선풍기|서큘레이터|실링팬/],
  ['무선청소기', /무선청소기/], ['로봇청소기', /로봇청소기/], ['침구청소기', /침구청소기/],
  ['스팀/물걸레 청소기·밀대', /스팀청소기|물걸레|청소밀대|스퀴지/], ['청소기(기타)', /청소기/],
  ['믹서/블렌더/초퍼/다지기', /믹서|블렌더|초퍼|쵸퍼|다지기/], ['전동 그라인더', /그라인더/],
  ['커피머신/커피용품', /커피머신|에스프레소/], ['토스터/오븐/전자레인지/그릴', /토스터|오븐|전자레인지|그릴/],
  ['인덕션/전기레인지', /인덕션|전기레인지/], ['전기포트/주전자', /전기포트|주전자/],
  ['냉장고/김치냉장고', /냉장고/], ['제습기/공기청정기', /제습기|공기청정기/],
  ['드라이기/헤어기기', /드라이기|헤어드라이어/], ['스팀다리미/다리미/의류관리', /다리미|의류관리/],
  ['욕실 환풍기', /환풍기/], ['에어건/청소기기', /에어건/], ['홈캠/스마트홈', /홈캠|홈카메라/],
  ['이동식TV/모니터', /이동식\s*(스마트)?TV|모니터/], ['프라이팬/웍/그릴팬', /프라이팬|그릴팬|웍|코팅팬/],
  ['냄비/쿡웨어 세트', /냄비|쿡웨어/], ['도마/커팅보드', /도마|커팅보드/],
  ['그릇/식기/접시', /그릇|식기|접시/], ['커트러리/수저', /커트러리|수저/],
  ['싱크볼', /싱크볼/], ['롤링카트/쇼핑카트', /롤링카트|폴딩카트|쇼핑카트/],
  ['빨래/세탁바구니', /빨래바구니|세탁바구니/], ['분리수거함', /분리수거함/],
  ['휴지통/쓰레기통', /휴지통|쓰레기통/], ['수건/타월', /수건|타월/],
  ['밀폐/보관/정리용기', /밀폐용기|보관용기|냉동용기|쌀통|진공용기/],
  ['주방·생활 수납/선반/서랍', /수납|선반|서랍|정리함/],
  ['가구(소파/의자/테이블)', /소파|의자|테이블|책장|가구/],
  ['조리도구 세트', /조리도구|키친툴|주방집게|토치/], ['칼/칼갈이/가위', /칼갈이|주방칼|식칼|나이프|칼세트|가위/],
  ['텀블러/물병/컵/보온병', /텀블러|물병|보온병/], ['액자/인테리어소품', /액자/],
  ['트리/시즌소품', /트리/], ['커튼/블라인드', /커튼|블라인드/],
  ['거울/조명/램프', /거울|조명|램프/], ['탈취제/방향제/향', /탈취제|방향제/],
  ['핫팩', /핫팩/], ['세제/캡슐세제', /세제/], ['욕실용품', /샤워기|욕실/]
];
// Similar cards must serve the same primary use. For audited broad groups, an ambiguous title stays ungrouped.
const SIMILAR_REFINEMENTS = {
  '매트리스커버/토퍼/패드': [['매트리스 커버·일체형 패드', /매트리스.{0,7}커버|매트리스패드.{0,3}커버/], ['토퍼', /토퍼/]],
  '이불/침구/베개': [['이불 보관·압축팩', /이불압축|침구압축/], [null, /건조대|이불커버|베개커버만/], ['베개', /필로우|경추피팅베개|라떼크림베개|^(?!.*이불).*베개(?!커버)/], ['담요·블랭킷', /블랭킷|담요/], ['이불·침구 세트', /이불|침구/]],
  '이동식TV/모니터': [['TV 보호기', /(?:티비|tv)(?:화면)?보호/], ['이동식 TV', /이동식.*(?:tv|티비)|프레미디.*(?:tv|티비)/], ['모니터', /모니터/]],
  '주방·생활 수납/선반/서랍': [['욕실 선반', /샤워부스선반|욕실.{0,5}선반/], ['수납 행거', /행거/], ['침대 밑 수납함', /언더베드|침대밑/], ['서랍 정리함', /서랍정리함|속옷정리함/], ['서랍장·서랍형 수납함', /서랍장|래폴드|레폴드|서랍(?:수납함|트롤리)/], ['수납장', /수납장|아일랜드장/], ['수납 선반', /선반/], ['모듈 수납함', /모듈수납함|적층수납함/]],
  '커피머신/커피용품': [['베개', /라떼크림베개|베개/], ['커피머신', /커피머신|에스프레소머신|에보라떼|전자동스팀라떼/], ['커피 그라인더', /커피.*그라인더|바라짜/]],
  '토스터/오븐/전자레인지/그릴': [[null, /전자레인지(?:용)?멀티쿠커|오븐팟/], ['토스터', /토스터|토스트기/], ['전자레인지', /전자레인지/], ['조리용 그릴 기기', /미니그릴|가스그릴|전기그릴/], ['오븐', /오븐/]],
  '가구(소파/의자/테이블)': [[null, /소파커버|책상정리용품|소파.{0,4}의자|소파.{0,7}안락체어/], ['테이블', /테이블/], ['책장', /책장/], ['책상·데스크', /책상|데스크/], ['소파', /소파|쇼파/], ['의자', /의자|안락체어/]],
  '러그/바닥매트': [['전기/탄소/온열매트', /탄소.{0,4}매트|카본.{0,4}매트|전기매트|온열러그매트/], ['시공·바닥 매트', /시공매트|베란다맞춤매트|코일매트/], ['발매트·주방매트', /발매트|주방매트|키친매트/], ['러그', /러그/]],
  '밀폐/보관/정리용기': [[null, /멀티충전기|냉동트레이/], ['쌀통', /쌀통/], ['진공 밀폐용기', /진공밀폐용기|바퀜|바큠씰/], ['냉동 보관용기', /냉동(?:실|밥|보관|밀폐|용기)|프리저핏|밥팩|땡스소윤/], ['밀폐·반찬용기', /밀폐|반찬통|반찬용기|옹기보관용기/]],
  '선풍기/서큘레이터/실링팬': [['실링팬', /실링팬/], ['이동식 주방 후드', /후드/], ['서큘레이터', /서큘레이터/], ['선풍기', /선풍기/]],
  '프라이팬/웍/그릴팬': [['실링팬', /실링팬/], ['믹싱볼', /믹싱볼|펀칭볼/], ['전자레인지 조리팬', /(?:전자)?렌[지즈](?:그릴)?팬|전자레인지.*팬/], ['그릴팬', /그릴팬/], ['웍', /웍/], ['프라이팬', /프라이팬|후라이팬|코팅팬|무쇠팬|플레이팅팬|접시팬|구리팬|버블팬|딥팬|소테팬|바첸팬|티타늄마스터팬/]],
  '냄비/쿡웨어 세트': [['계란찜기', /계란찜기/], ['찜기·스팀쿠커', /찜기|스팀쿠커/], ['전자레인지 조리팬', /전자렌[지즈]냄비/], ['쿡플레이트·요리팬', /쿡플레이트|바첸쿠커블웨어|요리팬|접시팬/], ['냄비', /냄비|뚝배기/], ['쿡웨어 세트', /쿡웨어|쿠킹웨어|쿠커블웨어/]],
  '그릇/식기/접시': [['식기건조대', /식기건조대/], ['식기세척기', /식기세척기/], ['스텐 밧드', /밧드/], ['믹싱볼', /믹싱볼/], ['프라이팬', /접시팬/], ['그릇·접시·식기 세트', /그릇|식기|접시|테이블웨어|코렐코디네이츠/]],
  '스팀/물걸레 청소기·밀대': [['스퀴지', /스퀴지|쓱퀴지/], ['청소 밀대', /밀대/], ['스팀청소기', /스팀청소기/], ['물걸레 청소기', /물걸레청소기/]],
  '청소기(기타)': [['창문청소기', /창문청소기/], ['습식청소기', /습식청소기/], ['자동비움 청소기', /자동(?:먼지)?비움/]],
  '칼/칼갈이/가위': [['칼갈이', /칼갈이/], ['감자칼·필러', /필러|감자칼/], ['주방가위', /가위/], ['주방칼', /주방칼|나이프|칼세트|식칼|셰프나이프/]],
  '압력솥/밥솥': [['전기밥솥', /쿠첸|쿠쿠|전기(?:압력)?밥솥/], ['가마솥', /가마솥/], ['압력솥', /압력솥|압력밥솥/]],
  '믹서/블렌더/초퍼/다지기': [['야채탈수기', /야채탈수기|스피너/], ['핸드블렌더', /핸드블렌더|도깨비방망이/], ['초퍼·다지기', /초퍼|쵸퍼|다지기/], ['블렌더·믹서', /블렌더|믹서/]],
  '제습기/공기청정기': [['제습기', /제습기/], ['공기청정기', /공기청정기/]],
  '욕실용품': [['앞치마', /앞치마/], ['샤워 선반·거치대', /거치대|선반/], ['샤워기·샤워건', /샤워기세트|샤워건/]],
  '에어건/청소기기': [['과일세척기', /과일세척기/], ['에어건', /에어건/]],
  '액자/인테리어소품': [['디지털 액자', /디지털액자/], ['장식 액자', /액자/]],
  '거울/조명/램프': [['거울', /거울/], ['조명·램프', /조명|램프/]],
  '스팀다리미/다리미/의류관리': [['다리미판', /다리미판/], ['의류건조관리기', /의류건조관리기/], ['스팀다리미', /스팀.*다리미/]],
  '냉장고/김치냉장고': [['냉장고 정리용기', /냉장고정리용기/], ['김치냉장고', /김치냉장고/], ['냉장고', /냉장고/]],
  '홈캠/스마트홈': [['자동커튼레일', /커튼레일/], ['홈캠·홈카메라', /홈캠|홈카메라/]],
  '텀블러/물병/컵/보온병': [['싱크볼', /싱크볼/], ['텀블러', /텀블러/], ['보온병·보온주전자', /보온병|테이블팟/], ['물병', /물병/], ['머그컵', /머그/]],
  '지퍼백/진공포장/압축팩': [['이불 보관·압축팩', /압축팩/], ['지퍼백', /지퍼백/]],
  '조리도구 세트': [['조리용 토치', /토치/], ['조리도구 세트', /조리도구|키친웨어|키친툴|주방집게/]],
  '캐리어': [[null, /캐리어카트/], ['롤링카트/쇼핑카트', /롤링캐리어.{0,4}(?:55|80)l/], ['캐리어', /캐리어/]],
  '롤링카트/쇼핑카트': [['샤워기·샤워건', /샤워기|샤워건/], ['롤링카트/쇼핑카트', /카트/]],
  '롤팬/자동회전 조리기': [['회전 꼬치그릴', /꼬치그릴/], ['롤팬/자동회전 조리기', /롤팬|자동회전냄비|자동회전팬/]],
  '수건/타월': [['키친타월·종이타월', /키친타[월올]|종이타[월올]/], ['수건·타월', /수건|타[월올]/]],
  '음식물처리기': [['김치냉장고', /김치냉장고/], ['음식물처리기', /음식물처리기|플렌더|푸드사이클러/]],
  '정수기/연수기': [['연수기', /연수기/], ['필터형 물병 정수기', /브리타|정수물병/], ['정수기', /정수기/]],
  '전기/탄소/온열매트': [['전기요·전기담요', /전기요|전기담요/], ['전기/탄소/온열매트', /매트/]],
};
function refineSimilarGroup(group, title) {
  if (!group || !Object.hasOwn(SIMILAR_REFINEMENTS, group)) return group;
  const text = title.normalize('NFKC').toLowerCase().replace(/\s+/gu, '');
  return SIMILAR_REFINEMENTS[group].find(([, pattern]) => pattern.test(text))?.[0] ?? null;
}
function similarGroupOf(el) {
  if (el._similarGroup !== undefined) return el._similarGroup;
  const code = String(el.dataset.cardId || '').replace(/^ig:/, '');
  let group = SIMILAR_BY_CODE.get(code) || null;
  const title = el.querySelector('h3')?.textContent || '';
  if (!group) {
    for (const [name, re] of SIMILAR_RULES) if (re.test(title)) { group = name; break; }
  }
  group = refineSimilarGroup(group, title);
  el._similarGroup = group;
  return group;
}
let sortedCards = [];
let expandedSimilar = null;

const defaultYearOptions = [...$("yearSelect").options]; const defaultMonthOptions = [...$("monthSelect").options];
const categoryButtons = [...$("filterbar").querySelectorAll('.segment[data-group="cat"] button[data-v]')];
const SESSION_KEY = 'gift-list-session';
function saveSession(s){ try{ localStorage.setItem(SESSION_KEY, JSON.stringify({token:s.token,refreshToken:s.refreshToken,me:s.me})); }catch{} }
function clearSavedSession(){ try{ localStorage.removeItem(SESSION_KEY); }catch{} }
function showSkeleton(){ const sk=$("skeleton"); if(!sk.children.length){ for(let i=0;i<8;i++){ const d=document.createElement('div'); d.className='skeleton-card'; d.innerHTML='<div class="skeleton-block skeleton-img"></div><div class="skeleton-block skeleton-line"></div><div class="skeleton-block skeleton-line short"></div>'; sk.appendChild(d);} } sk.hidden=false; }
function hideSkeleton(){ $("skeleton").hidden=true; }
function renderSortChips(){ document.querySelectorAll('#sortChips .sortchip').forEach(b=>{ const i=state.sortKeys.indexOf(b.dataset.sort); b.classList.toggle('on',i>=0); const badge=b.querySelector('.sortbadge'); badge.hidden=i<0; badge.textContent=i>=0?String(i+1):''; }); }

function updateUpdatedDate() {
  const latest = [...cards.values()]     .map(card => card.el.dataset.upload || '')     .filter(value => /^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/.test(value))     .sort()     .at(-1);
  if (!latest) return;
  const [year, month, day] = latest.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));   if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return;
  const weekday = '일월화수목금토'[date.getUTCDay()];
  document.getElementById('updatedDate').textContent = '최종 업데이트: ' + month + '/' + day + '(' + weekday + ')';

}
function showText(element, text) {
  element.textContent = text;
  element.hidden = !text;
}
function isCurrent(s) { return !!s && s === session && !s.abort.signal.aborted; }
function supabase(path, opts = {}, accessToken) {
  return fetch(cfg.supabaseUrl.replace(/\/+$/, "") + path, {
    ...opts, cache: "no-store", credentials: "omit", redirect: "error",
    headers: { apikey: cfg.anonKey, ...(accessToken ? { authorization: "Bearer " + accessToken } : {}),
      ...(opts.body ? { "content-type": "application/json" } : {}) }
  });
}
function refreshSession(s) {
  if (!isCurrent(s) || !s.refreshToken) return false;
  if (!s.refreshWork) s.refreshWork = (async () => {
    const r = await supabase("/auth/v1/token?grant_type=refresh_token", { method: "POST", signal: s.abort.signal,
      body: JSON.stringify({ refresh_token: s.refreshToken }) });
    if (!r.ok || !isCurrent(s)) return false;
    const data = await r.json();
    if (!isCurrent(s) || !data.access_token || !data.refresh_token) return false;
    s.token = data.access_token;
    s.refreshToken = data.refresh_token;
    saveSession(s);
    return true;
  })().finally(() => { s.refreshWork = null; });
  return s.refreshWork;
}
async function authorized(s, path, opts = {}) {
  if (!isCurrent(s)) throw new Error("세션이 종료되었습니다.");
  const send = token => supabase(path, { ...opts, signal: s.abort.signal }, token);
  const previousToken = s.token;
  let r = await send(previousToken);
  if (r.status === 401 && isCurrent(s) && (s.token !== previousToken || await refreshSession(s)) && isCurrent(s)) {
    r = await send(s.token);
  }
  if (r.status === 401 && isCurrent(s)) endSession("로그인이 만료되었습니다. 다시 들어와 주세요.");
  if (!r.ok || !isCurrent(s)) throw new Error("서버 요청을 완료하지 못했습니다.");
  return r;
}
/* ui_cards can exceed the default 1,000-row cap, so page through all rows with limit/offset. */
async function readCardRows(s) {
  const pageSize = 500, rows = [];
  for (let offset = 0; ; offset += pageSize) {
    const page = await readRows(s, paths.cards + "&limit=" + pageSize + "&offset=" + offset);
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}
async function readRows(s, path) {
  const rows = await (await authorized(s, path)).json();
  if (!Array.isArray(rows)) throw new Error("잘못된 데이터 응답");
  return rows;
}

// The template is inert. Only the original HTML vocabulary is accepted, before any DOM insertion.
const tags = new Set("a article b button dd details div dl dt figcaption figure footer h2 h3 img li p span summary table tbody td th thead tr ul".split(" "));
const tagAttributes = {
  a: "href rel target", article: "data-band data-cat data-checked data-comments data-copyline data-end data-favid data-future data-futureflag data-group data-likes data-market data-new data-now data-nowflag data-source data-start data-status data-upload",
  button: "aria-label aria-pressed data-groupbtn data-v type", details: "style", div: "data-sellergroup id",
  img: "alt loading src", span: "title", summary: "style", tr: "data-cats"
};
const inlineStyles = { details: "margin:24px 0", summary: "cursor:pointer;color:#888" };
function safeLink(value) {
  if (!/^https?:\/\//i.test(value) || /[\u0000-\u001f\u007f]/.test(value)) return false;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}
function validatedFragment(html) {
  if (typeof html !== "string" || !html.trim()) throw new Error("비어 있는 화면 조각");
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  for (const child of tpl.content.childNodes) {
    if (child.nodeType !== 1 && !(child.nodeType === 3 && !child.textContent.trim())) throw new Error("잘못된 최상위 HTML");
  }
  for (const el of tpl.content.querySelectorAll("*")) {
    const tag = el.localName;
    if (el.namespaceURI !== "http://www.w3.org/1999/xhtml" || !tags.has(tag)) throw new Error("허용되지 않는 HTML 태그");
    for (const { name, value } of el.attributes) {
      if (name !== "class" && !tagAttributes[tag]?.split(" ").includes(name)) throw new Error("허용되지 않는 HTML 속성");
      if ((name === "href" && !safeLink(value)) ||
          (name === "src" && !/^data:image\/(?:webp|png|jpeg|gif|avif);base64,[A-Za-z0-9+/]+={0,2}$/i.test(value)) ||
          (name === "style" && inlineStyles[tag] !== value) ||
          (name === "id" && (tag !== "div" || !["guide", "sellers"].includes(value))) ||
          (name === "target" && value !== "_blank") || (name === "type" && value !== "button") ||
          (name === "loading" && value !== "lazy") ||
          (name === "data-upload" && !/^\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])$/.test(value))) throw new Error("허용되지 않는 HTML 속성 값");
    }
    if (tag === "a" && el.target === "_blank") el.relList.add("noopener", "noreferrer");
  }
  return [...tpl.content.children];
}
function cardId(value) {
  if ((typeof value !== "string" && typeof value !== "number") || String(value).trim() === "") throw new Error("잘못된 카드 ID");
  return String(value);
}

function addCoupangPriceHelp(card) {
  const row = [...card.querySelectorAll('.pricefield')].find(field => field.querySelector('dt')?.textContent.trim() === '시중가');
  const price = row?.querySelector('dd');
  if (!price) return;
  const source = [...price.querySelectorAll('a[href]')].find(link => {
    try {
      const url = new URL(link.href);
      return url.protocol === 'https:' && ['www.coupang.com', 'm.coupang.com', 'coupang.com'].includes(url.hostname) &&
        /^\/(?:vp|vm)\/products\/\d+\/?$/.test(url.pathname);
    } catch { return false; }
  });
  if (!source || price.querySelector('.coupang-price-help')) return;
  const title = card.querySelector('h3')?.textContent.trim();
  const help = document.createElement('details');
  help.className = 'coupang-price-help';
  const summary = document.createElement('summary');
  summary.textContent = '쿠팡 링크가 안 열리나요?';
  const explanation = document.createElement('p');
  explanation.textContent = title ? '쿠팡 홈에서 카드 상품명을 검색하세요. 검색 결과는 기존 시중가 출처와 다를 수 있어요.' : '쿠팡 홈에서 카드 상품명을 검색해 보세요.';
  const actions = document.createElement('div');
  actions.className = 'coupang-price-actions';
  const home = document.createElement('a');
  home.href = 'https://www.coupang.com/';
  home.target = '_blank';
  home.rel = 'noopener noreferrer';
  home.textContent = '쿠팡 홈 열기';
  actions.append(home);
  if (title) {
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.textContent = '상품명 복사';
    const status = document.createElement('span');
    status.setAttribute('role', 'status');
    const manual = document.createElement('input');
    manual.setAttribute('aria-label', '쿠팡에서 검색할 상품명');
    manual.value = title;
    manual.readOnly = true;
    manual.hidden = true;
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(title);
        manual.hidden = true;
        status.textContent = '상품명을 복사했어요.';
      } catch {
        manual.hidden = false;
        manual.focus();
        manual.select();
        status.textContent = '선택된 상품명을 직접 복사하세요.';
      }
    });
    actions.append(copy, status, manual);
  }
  help.append(summary, explanation, actions);
  price.append(help);
}

function parseCardRows(rows) {
  if (!rows.length) throw new Error("카드가 비어 있습니다.");
  const parsed = new Map(), counts = new Map();
  let index = 0;
  for (const row of rows) {
    const id = cardId(row.card_id);
    const [el, extra] = validatedFragment(row.html);
    const bar = el?.querySelector('.sellerbar');
    const like = bar?.querySelector('button.favbtn'), hide = bar?.querySelector('button.hidebtn');
    if (parsed.has(id) || extra || !el?.matches('article.card') || !like || !hide || el.querySelector('[id], article')) throw new Error("잘못된 카드 HTML");
    addCoupangPriceHelp(el);
    el.dataset.cardId = id;
    el._originalPosition = index;
    const group = el.dataset.group;
    if (group) counts.set(group, (counts.get(group) || 0) + 1);
    parsed.set(id, { el, like: addTeamControl(like, 'like', index), hide: addTeamControl(hide, 'hide', index) });
    index++;
  }
  return { parsed, counts };
}
function parsePanels(rows) {
  const parsed = new Map();
  for (const { panel_id: id, html } of rows) {
    if (!['guide', 'sellers', 'extras'].includes(id) || parsed.has(id)) throw new Error("잘못된 패널 ID");
    const els = validatedFragment(html);
    if (id === 'extras' ? (!els.length || els.some(el => !el.matches('details, footer'))) :
      (els.length !== 1 || !els[0].matches(`div.${id}#${id}`))) throw new Error("잘못된 패널 HTML");
    if (els.some(el => el.querySelector('[id], article'))) throw new Error("잘못된 패널 속성");
    parsed.set(id, els);
  }
  if (parsed.size !== 3) throw new Error("패널이 누락되었습니다.");
  return parsed;
}
function parseOwnActions(rows) {
  const parsed = new Map();
  for (const row of rows) {
    const id = cardId(row.card_id);
    if (!Object.hasOwn(actionLabels, row.action)) throw new Error("잘못된 개인 행동 응답");
    if (!parsed.has(id)) parsed.set(id, new Set());
    parsed.get(id).add(row.action);
  }
  return parsed;
}
function parseTeamActions(rows) {
  const result = new Map();
  for (const row of rows) {
    const id = cardId(row.card_id);
    if (!Object.hasOwn(actionLabels, row.action) || !Number.isInteger(row.actor_count) || row.actor_count < 0 ||
        !Array.isArray(row.actor_names) || !row.actor_names.every(name => typeof name === "string")) throw new Error("잘못된 팀 행동 응답");
    if (!result.has(id)) result.set(id, new Map());
    result.get(id).set(row.action, { count: row.actor_count, names: [...row.actor_names].sort() });
  }
  return result;
}
function sameTeamActions(a, b) {
  return a?.size === b.size && [...b].every(([id, actions]) => {
    const old = a.get(id);
    return old?.size === actions.size && [...actions].every(([action, value]) => {
      const prev = old.get(action);
      return prev?.count === value.count && prev.names.length === value.names.length &&
        value.names.every((name, i) => name === prev.names[i]);
    });
  });
}
function teamCount(id, action) { return teamActions?.get(id)?.get(action)?.count ?? 0; }
function setTeamNotice(message, retry = false) {
  $("teamStatus").textContent = message;
  $("teamNotice").hidden = !message;
  $("teamRetry").hidden = !retry;
}
async function loadTeamActions(s) {
  try {
    const next = parseTeamActions(await readRows(s, paths.team));
    if (!isCurrent(s)) return;
    const changed = !sameTeamActions(teamActions, next);
    teamActions = next;
    setTeamNotice('');
    if (changed) { renderActions(); applySort(); apply(); }
    grid.hidden = false;
  } catch {
    if (!isCurrent(s)) return;
    setTeamNotice(teamActions
      ? "팀 좋아요와 숨김을 새로 불러오지 못했습니다. 마지막으로 확인한 상태를 표시합니다."
      : "팀 좋아요와 숨김을 불러오지 못했습니다. 다시 시도해 주세요.", true);
  }
}
function refreshTeamActions(s, afterWrite = false) {
  if (!isCurrent(s)) return;
  if (s.teamWork && !afterWrite) return s.teamWork;
  const request = (s.teamWork ?? Promise.resolve()).then(() => {
    if (isCurrent(s)) return loadTeamActions(s);
  }).finally(() => { if (s.teamWork === request) s.teamWork = null; });
  s.teamWork = request;
  return request;
}

async function login(e) {
  e.preventDefault();
  if ($("loginBtn").disabled) return;
  $("loginBtn").disabled = true;
  $("loginBtn").textContent = "로그인 중";
  showText($("loginErr"), "");
  $("login").hidden = true;
  app.hidden = false;
  grid.hidden = true;
  showSkeleton();
  let s;
  try {
    if (!cfg?.supabaseUrl || !cfg?.anonKey) throw new Error("서비스 설정을 불러오지 못했습니다.");
    const request = supabase("/functions/v1/login", { method: "POST", body: JSON.stringify({ password: $("pw").value }) });
    $("pw").value = "";
    const r = await request;
    if (r.status === 401 || r.status === 400) throw new Error("비밀번호가 맞지 않습니다.");
    if (r.status === 429) throw new Error("로그인 시도가 너무 많습니다. 잠시 후 다시 시도해 주세요.");
    if (!r.ok) throw new Error("로그인 서버에 연결하지 못했습니다. 다시 시도해 주세요.");
    const data = await r.json();
    if (typeof data.token !== "string" || !data.token || (typeof data.user?.name !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.user?.id))) throw new Error("로그인 응답을 확인하지 못했습니다.");
    s = session = { token: data.token, refreshToken: data.refresh_token || null, me: data.user, abort: new AbortController() };
    saveSession(s);
    try { await enter(s); }
    catch {
      if (isCurrent(s)) endSession("후보 리스트를 불러오지 못했습니다. 다시 로그인해 주세요.", false);
    }
  } catch (error) {
    hideSkeleton();
    app.hidden = true;
    $("login").hidden = false;
    showText($("loginErr"), error instanceof TypeError ? "서버에 연결하지 못했습니다. 다시 시도해 주세요." : error.message);
  } finally {
    $("pw").value = "";
    $("loginBtn").disabled = false;
    $("loginBtn").textContent = "들어가기";
  }
}
async function enter(s) {
  const [cardRows, panelRows, actRows] = await Promise.all([readCardRows(s), readRows(s, paths.panels), readRows(s, paths.actions + "&user_id=eq." + encodeURIComponent(s.me.id))]);
  if (!isCurrent(s)) return;
  const catalog = parseCardRows(cardRows);
  const privatePanels = parsePanels(panelRows);
  myActions = parseOwnActions(actRows);
  cards = catalog.parsed; updateUpdatedDate();
  groupCounts = catalog.counts;
  const beforeGrid = [...privatePanels.get('guide'), ...privatePanels.get('sellers')];
  const afterGrid = privatePanels.get('extras');
  panels = [...beforeGrid, ...afterGrid];
  grid.before(...beforeGrid);
  grid.after(...afterGrid);
  grid.replaceChildren(...[...cards.values()].map(card => card.el));
  applySort();
  hideSkeleton();
  fillPeriods();
  $("who").textContent = s.me.name + (s.me.is_admin === true ? " (관리자)" : "");
  $("adminBtn").hidden = s.me.is_admin !== true;
  $("login").hidden = true;
  app.hidden = false;
  setTeamNotice("팀 좋아요와 숨김을 불러오는 중입니다.");
  clearInterval(refreshTimer);
  refreshTimer = setInterval(() => { if (document.visibilityState === "visible") refreshTeamActions(s); }, 30000);
  await refreshTeamActions(s);
}
function endSession(message = '', focus = true) {
  clearSavedSession();
  hideSkeleton();
  const previous = session;
  session = null;
  if (previous) {
    previous.token = previous.refreshToken = previous.me = null;
    previous.abort.abort();
  }
  clearInterval(refreshTimer);
  app.hidden = true;
  grid.hidden = true;
  showPopover(null);
  grid.replaceChildren();
  panels.forEach(el => el.remove());
  panels = [];
  cards.clear(); groupCounts.clear(); myActions.clear(); pendingActions.clear();
  teamActions = null;
  closeAudit();
  $("adminBtn").hidden = true;
  $("who").textContent = "";
  state = initialFilters();
  expandedGroups.clear(); expandedSimilar = null; sortedCards = [];
  $("yearSelect").replaceChildren(...defaultYearOptions); $("yearSelect").value = 'all'; $("monthSelect").replaceChildren(...defaultMonthOptions);
  $("monthSelect").value = 'all';
  renderSortChips();
  $("priceMin").value = $("priceMax").value = '';
  $("favCount").textContent = $("hiddenCount").textContent = '0';
  renderCategoryCounts();
  $("filterbar").querySelectorAll('.segment[data-group] button').forEach(b => b.classList.toggle('on', b.dataset.v === 'all'));
  $("filterbar").querySelectorAll('button.toggle').forEach(b => { b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); });
  setView('list', false);
  setTeamNotice('');
  showText($("actionErr"), '');
  showText($("loginErr"), message);
  $("loginForm").reset();
  $("login").hidden = false;
  if (focus) $("pw").focus({ preventScroll: true });
}

// 13:47 list matching/group/sort behavior; fav and hidden now come from the shared team state.
function matchesCommonFilters(c, ignoreFav=false){
  let show=true;
  if(show&&(state.year!=='all'||state.month!=='all')){
    const upload=(c.dataset.upload||'').slice(0,7); show=MONTH.test(upload)&&(state.year==='all'||upload.slice(0,4)===state.year)&&(state.month==='all'||upload.slice(5,7)===state.month);
  }
  if(show&&(state.priceMin!==null||state.priceMax!==null)){
    const mp=parseInt(c.dataset.market,10);
    show=!isNaN(mp)&&(state.priceMin===null||mp>=state.priceMin)&&(state.priceMax===null||mp<=state.priceMax);
  }
  if(show&&state.flags.has('fav')&&!ignoreFav)show=teamCount(c.dataset.cardId, 'like')>0;
  if(show)show=state.flags.has('hidden')?teamCount(c.dataset.cardId, 'hide')>0:teamCount(c.dataset.cardId, 'hide')===0;
  return show;
}
function renderCategoryCounts(results){
  for(const button of categoryButtons){
    const counter=button.querySelector('.category-count');
    const result=results?.get(button.dataset.v);
    const text=result?' '+result.count.toLocaleString('ko-KR'):'';
    if(counter.textContent!==text)counter.textContent=text;
    counter.hidden=!result;
  }
}
function apply(){
  const scrollY = window.scrollY;
  const results=new Map(categoryButtons.map(b=>[b.dataset.v,{count:0,groups:new Set()}]));
  const matchingCommon = sortedCards.filter(c=>matchesCommonFilters(c));
  const matching = state.cat==='all' ? matchingCommon : matchingCommon.filter(c=>c.dataset.cat===state.cat);
  // 찜한 것만에서는 찜한 카드가 대표 카드 형태 그대로 보이도록, 그룹 멤버는
  // 찜 여부만 제외한 나머지 필터(기간·가격·숨김·카테고리) 기준으로 가져온다.
  // 그래야 대표 카드만 찜했어도 펼치기로 비슷한 상품 전체를 볼 수 있다.
  const favOn = state.flags.has('fav');
  const poolCommon = favOn ? sortedCards.filter(c=>matchesCommonFilters(c,true)) : matchingCommon;
  const pool = state.cat==='all' ? poolCommon : poolCommon.filter(c=>c.dataset.cat===state.cat);
  // 비슷한 상품 그룹별 멤버 카드 (정렬 순서 유지)
  const similarMembers = new Map();
  for(const c of pool){
    const g=similarGroupOf(c);
    if(g){ if(!similarMembers.has(g))similarMembers.set(g,[]); similarMembers.get(g).push(c); }
  }
  // 카테고리 카운트용: 현재 필터에 매칭된 카드 기준 그룹 대표 (기존 동작 유지)
  const similarRep = new Map(); // group -> representative el
  {
    const matched = new Map();
    for(const c of matching){
      const g=similarGroupOf(c);
      if(g){ if(!matched.has(g))matched.set(g,[]); matched.get(g).push(c); }
    }
    for(const [g,members] of matched) if(members.length>=2) similarRep.set(g,members[0]);
  }
  const dupSeen = new Set();
  const visible = new Set();
  for(const c of matching){
    const g=similarGroupOf(c);
    if(g && similarMembers.get(g)?.length>=2){
      // 일반 목록은 대표 1장만, 찜한 것만은 찜한 카드 전부를 대표 형태로 표시
      if(favOn || similarMembers.get(g)[0]===c) visible.add(c);
      continue;
    }
    const dup=c.dataset.group;
    if(dup && !expandedGroups.has(dup)){
      if(dupSeen.has(dup)) continue;
      dupSeen.add(dup);
    }
    visible.add(c);
  }
  // 펼친 그룹의 패널 멤버: 이미 대표로 보이는 카드를 제외한 나머지 전부
  const panelMembers = expandedSimilar
    ? (similarMembers.get(expandedSimilar)||[]).filter(c=>!visible.has(c))
    : [];
  // 펼치기 버튼이 붙는 대표 카드와, 패널을 붙일 첫 대표 카드
  const repCards = new Set(); const firstRepByGroup = new Map();
  for(const c of visible){
    const g=similarGroupOf(c);
    if(!g) continue;
    const members=similarMembers.get(g)||[];
    if(members.length<2) continue;
    if(!members.some(m=>!visible.has(m))) continue;
    repCards.add(c);
    if(!firstRepByGroup.has(g)) firstRepByGroup.set(g,c);
  }
  // 카테고리 카운트: 접힌 그룹은 범위마다 1장, 펼친 그룹은 표시 카드 전부
  for(const [scope,result] of results){
    const seen=new Set();
    for(const c of matchingCommon){
      if(scope!=='all' && c.dataset.cat!==scope) continue;
      const g=similarGroupOf(c);
      // 이 범위에서 그룹 멤버가 2장 이상인지
      if(g && expandedSimilar!==g){
        const members=matchingCommon.filter(x=>similarGroupOf(x)===g && (scope==='all'||x.dataset.cat===scope));
        if(members.length>=2){ if(seen.has('s:'+g)) continue; seen.add('s:'+g); result.count++; continue; }
      }
      const dup=c.dataset.group;
      if(dup && !expandedGroups.has(dup) && !(g&&similarRep.has(g))){
        if(seen.has('d:'+dup)) continue; seen.add('d:'+dup);
      }
      result.count++;
    }
  }
  renderCategoryCounts(teamActions?results:undefined);
  // DOM 배치: 대표 카드 순서대로, 펼친 그룹 멤버는 대표 아래 전체 너비 패널에
  const nodes=[];
  const panelSet=new Set(panelMembers);
  for(const c of sortedCards){
    if(panelSet.has(c)) continue; // 펼친 멤버는 대표 아래 패널에 배치되므로 숨기지 않음
    if(!visible.has(c)) { c.style.display='none'; continue; }
    c.style.display='flex';
    nodes.push(c);
    const g=similarGroupOf(c);
    if(g && firstRepByGroup.get(g)===c && expandedSimilar===g && panelMembers.length){
      const panel=document.createElement('div');
      panel.className='similar-panel';
      const head=document.createElement('div');
      head.className='similar-panel-head';
      head.textContent=g+' · 비슷한 상품 '+panelMembers.length+'개';
      const inner=document.createElement('div');
      inner.className='similar-grid';
      for(const m of panelMembers){
        m.style.display='flex';
        // 펼친 멤버 카드 안에서는 펼치기 버튼을 숨긴다(중첩 펼치기 방지)
        m.querySelectorAll(':scope > .similar-btn,[data-groupbtn]').forEach(b=>{ b.hidden=true; });
        inner.appendChild(m);
      }
      // 펼친 영역 맨 아래에도 접기 버튼: 다시 위로 올라가지 않아도 접을 수 있게
      const foot=document.createElement('button');
      foot.type='button'; foot.className='similar-collapse-btn';
      foot.dataset.similarBtn=g; foot.dataset.similarCollapse='1';
      foot.textContent='비슷한 상품 '+panelMembers.length+'개 접기 ▲';
      panel.append(head,inner,foot);
      nodes.push(panel);
    }
  }
  // DOM 순서가 그대로면 재배치하지 않는다. replaceChildren으로 포커스된 버튼이
  // DOM에서 빠졌다 다시 들어가면 브라우저 스크롤 앵커링/포커스 상실이
  // 동기 스크롤 복원 이후 프레임에서 스크롤을 상단으로 덮어쓴다(PR #9 부족분).
  const current=[...grid.children];
  const sameOrder=current.length===nodes.length&&current.every((n,i)=>n===nodes[i]);
  if(!sameOrder){
    const focused=grid.contains(document.activeElement)?document.activeElement:null;
    const anchorCard=focused?.closest('.card')||nodes.find(n=>n.classList?.contains('card')&&n.getBoundingClientRect().bottom>0);
    const anchorTop=anchorCard?anchorCard.getBoundingClientRect().top:null;
    const token=grid._scrollRestoreToken=(grid._scrollRestoreToken||0)+1;
    // 재배치 순간 페이지 높이가 줄어 스크롤이 클램프되지 않게 높이 고정
    if(grid.offsetHeight)grid.style.minHeight=grid.offsetHeight+'px';
    grid.replaceChildren(...nodes);
    if(focused&&focused.isConnected)focused.focus({preventScroll:true});
    const restoreScroll=()=>{
      if(grid._scrollRestoreToken!==token)return;
      if(anchorCard&&anchorTop!==null&&anchorCard.isConnected&&anchorCard.style.display!=='none'){
        const delta=anchorCard.getBoundingClientRect().top-anchorTop;
        if(delta)window.scrollBy(0,delta);
      }else if(window.scrollY!==scrollY)window.scrollTo(0,scrollY);
    };
    restoreScroll();
    // 앵커링/레이아웃 확정 후 프레임에서 한 번 더 복원
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(grid._scrollRestoreToken!==token)return;
      grid.style.minHeight='';
      restoreScroll();
    }));
  }
  // 비슷한 상품 버튼 갱신 (대표 카드에만)
  for(const c of sortedCards){
    let btn=c.querySelector(':scope > .similar-btn');
    const g=similarGroupOf(c);
    const isRep = repCards.has(c);
    if(isRep){
      if(!btn){ btn=document.createElement('button'); btn.type='button'; btn.className='similar-btn'; c.appendChild(btn); }
      const n=similarMembers.get(g).filter(m=>!visible.has(m)).length;
      btn.dataset.similarBtn=g;
      btn.textContent='비슷한 상품 '+n+'개 '+(expandedSimilar===g?'접기 ▲':'펼치기 ▼');
      btn.hidden=false;
      const dupBtn=c.querySelector('[data-groupbtn]'); if(dupBtn) dupBtn.hidden=true;
    } else {
      if(btn) btn.hidden=true;
      // 패널 멤버가 아닌 카드의 동시 공구 버튼은 복원(패널 안에서 숨겼던 것)
      const dupBtn=c.querySelector('[data-groupbtn]');
      if(dupBtn && !panelSet.has(c)) dupBtn.hidden=false;
    }
  }
  grid.querySelectorAll('[data-groupbtn]').forEach(b=>{
    const g=b.dataset.groupbtn;
    const total=groupCounts.get(g)||0;
    b.textContent='동시 공구 '+total+'개 셀러 · '+(expandedGroups.has(g)?'접기':'펼치기');
  });
  if (openPopover && !openPopover.closest('.card')?.offsetParent) showPopover(null);
}
function followerVal(c){
  const text=c.querySelector('div.sellerbar .followers b')?.textContent.trim().replace(/,/g,'')||'';
  const n=/^\d+$/.test(text)?Number(text):NaN;
  return Number.isSafeInteger(n)&&n>0?n:null;
}
function sortByKeys(keys){
  const groups=new Map(),blocks=[];
  const val=(m,k)=>k==='comments'?m.comments:k==='likes'?m.likes:k==='teamLikes'?m.teamLikes:m.count;
  const cmpKey=(a,b,k)=>{
    const va=val(a,k),vb=val(b,k);
    if(va===null&&vb!==null)return 1;
    if(vb===null&&va!==null)return -1;
    if(va===null||vb===null||va===vb)return 0;
    return k==='followers_asc'?va-vb:vb-va;
  };
  const compare=(a,b)=>{
    for(const k of keys){ const r=cmpKey(a,b,k); if(r)return r; }
    return b.comments-a.comments||b.likes-a.likes||a.index-b.index;
  };
  const all=[...cards.values()].map(card=>card.el);
  // 비슷한 그룹 크기 (전체 카드 기준 2장 이상만 묶음)
  const similarSizes=new Map();
  for(const el of all){ const g=similarGroupOf(el); if(g) similarSizes.set(g,(similarSizes.get(g)||0)+1); }
  all.forEach((el,index)=>{
    const sg=similarGroupOf(el);
    const g=(sg&&similarSizes.get(sg)>=2)?'similar:'+sg:(el.dataset.group?'dup:'+el.dataset.group:null);
    const meta={el,count:followerVal(el),comments:+el.dataset.comments||0,likes:+el.dataset.likes||0,teamLikes:teamCount(el.dataset.cardId,'like'),index:el._originalPosition??index};
    if(!g){blocks.push([meta]);return;}
    if(!groups.has(g)){const block=[];groups.set(g,block);blocks.push(block);}
    groups.get(g).push(meta);
  });
  for(const block of blocks)block.sort(compare);
  const rep=block=>{
    const k=keys[0]; if(!k)return block[0];
    return [...block].sort((a,b)=>cmpKey(a,b,k))[0];
  };
  blocks.sort((a,b)=>compare(rep(a),rep(b)));
  showPopover(null);
  sortedCards=blocks.flatMap(block=>block.map(m=>m.el));
  apply();
}
function applySort(){ sortByKeys(state.flags.has('fav')?['teamLikes','comments']:state.sortKeys); }function uploadMonths(){ return [...cards.values()].map(card=>card.el).map(c=>(c.dataset.upload||'').slice(0,7)).filter(m=>MONTH.test(m)); } function fillMonthOptions(){
  const sel=$("monthSelect");
  const months=[...new Set(uploadMonths().filter(m=>state.year==='all'||m.slice(0,4)===state.year).map(m=>m.slice(5,7)))].sort(); sel.replaceChildren(...defaultMonthOptions);
  months.forEach(m=>{const o=document.createElement('option');o.value=m;o.textContent=parseInt(m,10)+'월';sel.appendChild(o);}); if(!months.includes(state.month))state.month='all'; sel.value=state.month; } function fillPeriods(){ const sel=$("yearSelect"); const years=[...new Set(uploadMonths().map(m=>m.slice(0,4)))].sort().reverse(); sel.replaceChildren(...defaultYearOptions); years.forEach(y=>{const o=document.createElement('option');o.value=y;o.textContent=y+'년';sel.appendChild(o);}); if(!years.includes(state.year))state.year='all'; sel.value=state.year; fillMonthOptions();
}
$("filterbar").querySelectorAll('.segment[data-group]').forEach(row=>{
  row.querySelectorAll('button').forEach(b=>b.onclick=()=>{
    row.querySelectorAll('button').forEach(x=>x.classList.remove('on'));
    b.classList.add('on');
    state[row.dataset.group]=b.dataset.v;
    apply();
  });
});
$("filterbar").querySelectorAll('button.toggle').forEach(b=>b.onclick=()=>{
  b.classList.toggle('on');
  b.setAttribute('aria-pressed',b.classList.contains('on')?'true':'false');
  if(b.classList.contains('on'))state.flags.add(b.dataset.flag);
  else state.flags.delete(b.dataset.flag); applySort();
  apply();
});
document.querySelectorAll('#sortChips .sortchip').forEach(b=>b.addEventListener('click',()=>{
  const k=b.dataset.sort;
  const i=state.sortKeys.indexOf(k);
  if(i>=0)state.sortKeys.splice(i,1); else state.sortKeys.push(k);
  renderSortChips();
  applySort();
  apply();
}));
renderSortChips();
$("yearSelect").addEventListener('change',e=>{state.year=e.target.value;fillMonthOptions();apply();}); $("monthSelect").addEventListener('change',e=>{state.month=e.target.value;apply();});
{
  const minEl=$("priceMin"),maxEl=$("priceMax");
  function fmt(el){const v=el.value.replace(/[^0-9]/g,'');el.value=v?parseInt(v,10).toLocaleString('ko-KR'):'';}
  [minEl,maxEl].forEach(el=>el.addEventListener('input',()=>fmt(el)));
  function val(el){const v=el.value.replace(/[^0-9]/g,'');return v?parseInt(v,10):null;}
  function applyPrice(){state.priceMin=val(minEl);state.priceMax=val(maxEl);apply();}
  $("priceApply").addEventListener('click',applyPrice);
  [minEl,maxEl].forEach(el=>el.addEventListener('keydown',e=>{if(e.key==='Enter')applyPrice();}));
  $("priceClear").addEventListener('click',()=>{minEl.value='';maxEl.value='';applyPrice();});
}
const viewToggleBtn=$("viewToggle"), sellerToggleBtn=$("sellerToggle");
function setView(view, scroll = true){
  showPopover(null);
  document.body.classList.toggle('guide-on',view==='guide');
  document.body.classList.toggle('sellers-on',view==='sellers');
  viewToggleBtn.textContent=view==='guide'?'후보 리스트로 돌아가기':'기준·작업 방식';
  sellerToggleBtn.textContent=view==='sellers'?'후보 리스트로 돌아가기':'셀러 리스트';
  if (scroll) window.scrollTo({top:0});
}
viewToggleBtn.addEventListener('click',()=>setView(document.body.classList.contains('guide-on')?'list':'guide'));
sellerToggleBtn.addEventListener('click',()=>setView(document.body.classList.contains('sellers-on')?'list':'sellers'));
app.addEventListener('click', e => {
  const b = e.target.closest('#sellers .sellerfilter button');
  if (!session || !b) return;
  const sellers = b.closest('#sellers');
  sellers.querySelectorAll('.sellerfilter button').forEach(x=>x.classList.remove('on'));
  b.classList.add('on');
  const v=b.dataset.v;
  sellers.querySelectorAll('.sellertable tbody tr').forEach(tr=>{
    tr.style.display=(v==='all'||(tr.dataset.cats||'').split(' ').includes(v))?'':'none';
  });
});

function addTeamControl(button, action, index) {
  const wrap = document.createElement('span');
  wrap.className = `team-action team-action-${action}`;
  button.before(wrap);
  button.dataset.ownAction = action;
  const tally = document.createElement('button');
  tally.type = 'button';
  tally.className = 'team-count';
  tally.dataset.teamCount = action;
  tally.setAttribute('aria-expanded', 'false');
  const popup = document.createElement('div');
  popup.id = `team-actors-${index}-${action}`;
  popup.className = 'team-actors';
  popup.hidden = true;
  tally.setAttribute('aria-controls', popup.id);
  wrap.append(button, tally, popup);
  return { button, tally, popup, actorsKey: null };
}
function renderOwnAction(id, action, button) {
  const mine = myActions.get(id)?.has(action) ?? false;
  const pending = pendingActions.get(id)?.has(action) ?? false;
  button.textContent = action === 'like' ? (mine ? '♥' : '♡') : (mine ? '숨김 해제' : '숨기기');
  button.classList.toggle('on', mine);
  button.setAttribute('aria-pressed', String(mine));
  if (pending) button.setAttribute('aria-disabled', 'true'); else button.removeAttribute('aria-disabled');
  const label = action === 'like' ? (mine ? '내 찜 해제' : '찜하기') : (mine ? '내 숨김 해제' : '숨기기');
  button.setAttribute('aria-label', label);
  button.title = label;
}
function renderActions() {
  const totals = { like: 0, hide: 0 };
  for (const [id, card] of cards) for (const action of Object.keys(actionLabels)) {
    const ui = card[action];
    renderOwnAction(id, action, ui.button);
    const { count, names } = teamActions?.get(id)?.get(action) ?? { count: 0, names: [] };
    if (count > 0) totals[action]++;
    ui.tally.textContent = String(count);
    ui.tally.classList.toggle('team-on', count > 0);
    ui.tally.setAttribute('aria-label', `팀 ${actionLabels[action]} ${count}명, ${actorLabels[action]} 보기`);
    ui.tally.title = `팀 ${actionLabels[action]} ${count}명`;
    const key = JSON.stringify([count, names]);
    if (ui.actorsKey === key) continue;
    ui.actorsKey = key;
    const heading = document.createElement('strong');
    heading.textContent = actorLabels[action];
    const body = document.createElement(names.length ? 'ul' : 'p');
    if (names.length) for (const name of names) {
      const li = document.createElement('li');
      li.textContent = name;
      body.append(li);
    } else body.textContent = count ? '표시할 이름이 없습니다.' : '아직 없습니다.';
    ui.popup.replaceChildren(heading, body);
  }
  $("favCount").textContent = totals.like;
  $("hiddenCount").textContent = totals.hide;
}
function showPopover(group, pinned = false) {
  if (group === openPopover) { popoverPinned = pinned; return; }
  if (openPopover) {
    openPopover.querySelector('[data-team-count]').setAttribute('aria-expanded', 'false');
    openPopover.querySelector('.team-actors').hidden = true;
  }
  openPopover = group;
  popoverPinned = pinned;
  if (group) {
    group.querySelector('[data-team-count]').setAttribute('aria-expanded', 'true');
    group.querySelector('.team-actors').hidden = false;
  }
}
grid.addEventListener('pointerover', e => {
  const group = e.target.closest('.team-action');
  if (e.pointerType === 'mouse' && group && e.target.closest('[data-team-count]') && !popoverPinned) showPopover(group);
});
grid.addEventListener('pointerout', e => {
  const group = e.target.closest('.team-action');
  if (e.pointerType === 'mouse' && group && group === openPopover && !popoverPinned &&
      !group.contains(e.relatedTarget) && !group.querySelector('[data-team-count]').matches(':focus-visible')) showPopover(null);
});
grid.addEventListener('focusin', e => {
  if (e.target.matches('[data-team-count]:focus-visible')) showPopover(e.target.closest('.team-action'));
});
grid.addEventListener('focusout', e => {
  if (openPopover?.contains(e.target) && !openPopover.contains(e.relatedTarget)) showPopover(null);
});
document.addEventListener('click', e => {
  if (openPopover && !openPopover.contains(e.target)) showPopover(null);
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && openPopover) showPopover(null); });
grid.addEventListener('click', async e => {
  const s = session;
  if (!isCurrent(s)) return;
  const similarBtn = e.target.closest('[data-similar-btn]');
  if (similarBtn) {
    const g=similarBtn.dataset.similarBtn;
    const collapsing = expandedSimilar===g;
    // 아래 접기 버튼으로 접으면 대표 카드 위치로 자동 스크롤
    const repCard = collapsing && similarBtn.dataset.similarCollapse
      ? similarBtn.closest('.similar-panel')?.previousElementSibling : null;
    expandedSimilar = collapsing ? null : g;
    apply();
    if(repCard && repCard.isConnected){
      // apply()의 스크롤 복원 프레임 이후에 이동
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        repCard.scrollIntoView({behavior:'smooth',block:'start'});
      }));
    }
    return;
  }
  const groupBtn = e.target.closest('[data-groupbtn]');
  if (groupBtn) {
    const g=groupBtn.dataset.groupbtn;
    if(expandedGroups.has(g))expandedGroups.delete(g); else expandedGroups.add(g);
    apply();
    return;
  }
  const tally = e.target.closest('button[data-team-count]');
  if (tally) {
    const group = tally.closest('.team-action');
    if (group === openPopover && popoverPinned) showPopover(null);
    else showPopover(group, true);
    return;
  }
  const b = e.target.closest('button[data-own-action]');
  if (!b || !teamActions) return;
  const id = b.closest('.card')?.dataset.cardId, action = b.dataset.ownAction;
  if (cards.get(id)?.[action]?.button !== b) return;
  if (!pendingActions.has(id)) pendingActions.set(id, new Set());
  const pending = pendingActions.get(id);
  if (pending.has(action)) return;
  pending.add(action);
  b.setAttribute('aria-disabled', 'true');
  showText($("actionErr"), '');
  const on = !myActions.get(id)?.has(action);
  try {
    await authorized(s, paths.action, { method: 'POST', body: JSON.stringify({ p_card_id: id, p_action: action, p_on: on }) });
    if (!isCurrent(s)) return;
    if (!myActions.has(id)) myActions.set(id, new Set());
    if (on) myActions.get(id).add(action); else myActions.get(id).delete(action);
    renderOwnAction(id, action, b);
    await refreshTeamActions(s, true);
  } catch {
    if (isCurrent(s)) showText($("actionErr"), '내 행동을 저장하지 못했습니다. 다시 시도해 주세요.');
  } finally {
    if (isCurrent(s)) {
      pending.delete(action);
      if (!pending.size) pendingActions.delete(id);
      renderOwnAction(id, action, b);
    }
  }
});

function closeAudit() {
  auditVersion++;
  $("admin").hidden = true;
  $("adminBtn").setAttribute('aria-expanded', 'false');
  showText($("adminStatus"), '');
  auditBody.replaceChildren();
}
$("adminBtn").addEventListener('click', async () => {
  const s = session;
  if (!isCurrent(s) || s.me.is_admin !== true) return;
  if (!$("admin").hidden) { closeAudit(); return; }
  const version = ++auditVersion;
  $("admin").hidden = false;
  $("adminBtn").setAttribute('aria-expanded', 'true');
  showText($("adminStatus"), '사용자 행동 내역을 불러오는 중입니다.');
  try {
    const rows = await readRows(s, paths.audit);
    if (!isCurrent(s) || version !== auditVersion) return;
    auditBody.replaceChildren(...rows.map(row => {
      const tr = document.createElement('tr');
      const date = new Date(row.created_at);
      const action = actionLabels[row.action] ?? '알 수 없는 행동';
      const event = row.event_type === 'set' ? '설정' : '해제';
      for (const value of [Number.isNaN(date.valueOf()) ? '' : date.toLocaleString('ko-KR'), row.user_name,
        `${row.card_title ?? ''}${row.seller_id ? ` (@${row.seller_id})` : ''}`, `${action} ${event}`]) {
        const td = document.createElement('td');
        td.textContent = value ?? '';
        tr.append(td);
      }
      return tr;
    }));
    showText($("adminStatus"), rows.length ? '' : '기록된 행동이 없습니다.');
  } catch {
    if (isCurrent(s) && version === auditVersion) showText($("adminStatus"), '관리자 내역을 불러오지 못했습니다. 닫은 뒤 다시 열어 주세요.');
  }
});
$("loginForm").addEventListener('submit', login);
$("logoutBtn").addEventListener('click', () => endSession());
$("teamRetry").addEventListener('click', () => refreshTeamActions(session));
window.addEventListener('focus', () => { if (!app.hidden) refreshTeamActions(session); });

// 저장된 세션이 있으면 비밀번호 없이 바로 진입
(async () => {
  try {
    const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    if (!saved?.token || !saved?.me?.id) return;
    $("login").hidden = true;
    app.hidden = false;
    grid.hidden = true;
    showSkeleton();
    const s = session = { token: saved.token, refreshToken: saved.refreshToken || null, me: saved.me, abort: new AbortController() };
    await enter(s);
  } catch {
    endSession('', false);
  }
})();
