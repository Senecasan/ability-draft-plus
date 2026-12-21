# Ability and Innate Mechanics Coverage — 7.42a

Updated on 2026-12-21 for the stacked Stage 7.4a branch. This is a coverage ledger, not proof that the listed abilities have been mechanically validated.

## Summary

- **Innate catalogue:** 127 hero models.
- **Innates with matching registered interaction rules:** 13; **catalogue-only:** 114. Catalogue-only means no curated rule is registered yet, not that no interaction exists.
- **Ability tag dataset:** 513 abilities.
- **Abilities with partial mechanic facts:** 92/513 (17.9%). These facts are focused records, not complete ability dossiers.
- **Abilities without a curated mechanic fact:** 421/513. They are pending research, not verified non-synergies.
- **Complete ability dossiers:** 0.
- **Generated per-ability damage profiles:** 0. Four manually reviewed Zeus spell facts plus Kunkka Torrent and Sand King Sand Storm cadence records are maintained separately in the curated mechanic index.
- **Bex & Bogg:** the runtime hero roster now contains 128 models and the database has Bex plus four Q/W/E/R rows (Stages 3.27a/3.27b, PRs #15/#16). Ability Draft eligibility remains community-reported rather than client-verified. Functional tags, classifier labels and hero-model templates still require authentic captures and review. Stage 7.4a adds a separate canonical model-owned Mouth of Madness fact, graded `needs_reproduction` / medium: the user-reported Bex + non-native Kunkka Torrent observation is the direct lead, while Sand Storm remains community-reported. Canonical matcher output is `possible`, not verified; no stack gain or cap is asserted.

## Innate-by-innate registry

> Bex & Bogg's legacy model-bound Mouth of Madness rule is registered in `INNATE_RULES`, with the innate profile held in `PENDING_INNATE_HERO_PROFILES`; Stage 7.4a now also records a canonical `hero_innate` fact in `HERO_MODEL_MECHANIC_FACTS`. The canonical fact remains provisional (`needs_reproduction` / medium) and can produce only possible diagnostic matches. The four core Q/W/E/R database rows are `bex_cosmic_horrors`, `bex_eldritch_grasp`, `bex_shriek` and `bex_howling_mass`; the innate, Engorge sub-ability and Scepter-only Tendril are not independent draft-pool rows. Bex is still not counted among the 127 reviewed innate-catalogue models or the 13 fully curated innate identities.

> Separate from the 13 catalogued innate identities, Faceless Void has a model adaptation for Chronosphere immunity. It is registered as `hero_model_adaptation` and is not counted as coverage for the catalogued `Distortion Field` innate.
>
> Alchemist's Aghanim's Scepter Synth is unlocked by drafting Greevil's Greed, but the current generated ability dataset has no Greevil's Greed ability key; it remains an ingestion blocker rather than a guessed rule.

> Coverage counts a rule only when its `innateName` matches the hero's catalogued innate. Ability Draft adaptations such as Bane's Nightmare behavior and Tinker's Keen Conveyance remain separately registered mechanics; they do not count as research coverage for Ichor of Nyctasha or Eureka!.

| Hero key | Innate | Interaction research status | Registered rule IDs |
|---|---|---|---|
| `abaddon` | Withering Mist | catalogue only — research pending | — |
| `abyssalunderlord` | Invading Force | catalogue only — research pending | — |
| `alchemist` | Greevil's Greed | catalogue only — research pending | — |
| `ancientapparition` | Bone Chill | catalogue only — research pending | — |
| `antimage` | Persecutor | catalogue only — research pending | — |
| `arc_warden` | Runic Infusion | catalogue only — research pending | — |
| `axe` | One Man Army | catalogue only — research pending | — |
| `bane` | Ichor of Nyctasha | catalogue only — research pending | — |
| `batrider` | Smoldering Resin | catalogue only — research pending | — |
| `beastmaster` | Inner Beast | rule registered | `beastmaster-inner-beast-player-controlled-units` |
| `bloodseeker` | Sanguivore | catalogue only — research pending | — |
| `bountyhunter` | Big Game Hunter | catalogue only — research pending | — |
| `brewmaster` | Liquid Courage | catalogue only — research pending | — |
| `bristleback` | Prickly | catalogue only — research pending | — |
| `broodmother` | Spider's Milk | catalogue only — research pending | — |
| `centaur` | Horsepower | catalogue only — research pending | — |
| `chaosknight` | Ahead, Armageddon | catalogue only — research pending | — |
| `chen` | Zealot | catalogue only — research pending | — |
| `clinkz` | Infernal Shred | catalogue only — research pending | — |
| `crystalmaiden` | Glacial Guard | catalogue only — research pending | — |
| `darkseer` | Quick Wit | catalogue only — research pending | — |
| `darkwillow` | Pixie Dust | catalogue only — research pending | — |
| `dawnbreaker` | Break of Dawn | catalogue only — research pending | — |
| `dazzle` | Weave | catalogue only — research pending | — |
| `deathprophet` | Witchcraft | catalogue only — research pending | — |
| `disruptor` | Electromagnetic Repulsion | catalogue only — research pending | — |
| `doombringer` | Lvl ? Pain | catalogue only — research pending | — |
| `dragonknight` | Dragon Blood | catalogue only — research pending | — |
| `drowranger` | Precision Aura | catalogue only — research pending | — |
| `earthshaker` | Slugger | catalogue only — research pending | — |
| `earthspirit` | Stone Remnant | rule registered | `earth-spirit-stone-remnant-magnetize-unlock` |
| `eldertitan` | Momentum | catalogue only — research pending | — |
| `emberspirit` | Immolation | catalogue only — research pending | — |
| `enchantress` | Rabble-Rouser | catalogue only — research pending | — |
| `enigma` | Event Horizon | catalogue only — research pending | — |
| `facelessvoid` | Distortion Field | catalogue only — research pending | — |
| `furion` | Spirit of the Forest | catalogue only — research pending | — |
| `grimstroke` | Ink Trail | catalogue only — research pending | — |
| `gyrocopter` | Afterburner | catalogue only — research pending | — |
| `hoodwink` | Mistwoods Wayfarer | catalogue only — research pending | — |
| `huskar` | Blood Magic | catalogue only — research pending | — |
| `invoker` | Invoke | catalogue only — research pending | — |
| `jakiro` | Double Trouble | catalogue only — research pending | — |
| `juggernaut` | Bladeform | catalogue only — research pending | — |
| `keeperofthelight` | Bright Speed | catalogue only — research pending | — |
| `kez` | Switch Discipline | catalogue only — research pending | — |
| `kunkka` | Admiral's Rum | catalogue only — research pending | — |
| `largo` | Encore | catalogue only — research pending | — |
| `legioncommander` | Outfight Them! | catalogue only — research pending | — |
| `leshrac` | Defilement | catalogue only — research pending | — |
| `lich` | Sacrifice | catalogue only — research pending | — |
| `lifestealer` | Ghoul Frenzy | catalogue only — research pending | — |
| `lina` | Slow Burn | catalogue only — research pending | — |
| `lion` | To Hell and Back | catalogue only — research pending | — |
| `lonedruid` | Summon Spirit Bear | rule registered | `lone-druid-summon-spirit-bear-savage-roar`, `lone-druid-summon-spirit-bear-spirit-link` |
| `luna` | Lunar Blessing | catalogue only — research pending | — |
| `lycan` | Pack Hunter | catalogue only — research pending | — |
| `magnataur` | Solid Core | catalogue only — research pending | — |
| `marci` | Special Delivery | catalogue only — research pending | — |
| `mars` | Dauntless | catalogue only — research pending | — |
| `medusa` | Mana Shield | catalogue only — research pending | — |
| `meepo` | Geomancy | catalogue only — research pending | — |
| `mirana` | Celestial Quiver | catalogue only — research pending | — |
| `monkey_king` | Mischief | rule registered | `monkey-king-mischief-wukongs-command-unlock` |
| `morphling` | Ebb and Flow | catalogue only — research pending | — |
| `muerta` | Supernatural | catalogue only — research pending | — |
| `nagasiren` | Eelskin | catalogue only — research pending | — |
| `necrolyte` | Sadist | catalogue only — research pending | — |
| `nevermore` | Necromastery | catalogue only — research pending | — |
| `nightstalker` | Hunter in the Night | catalogue only — research pending | — |
| `nyxassassin` | Scarab Metabolism | catalogue only — research pending | — |
| `obsidiandestroyer` | Essence Flux | catalogue only — research pending | — |
| `ogremagi` | Dumb Luck | catalogue only — research pending | — |
| `omniknight` | Degen Aura | catalogue only — research pending | — |
| `oracle` | Prognosticate | catalogue only — research pending | — |
| `pangolier` | Fortune Favors the Bold | catalogue only — research pending | — |
| `phantomassassin` | Blur | catalogue only — research pending | — |
| `phantomlancer` | Illusory Armaments | rule registered | `phantom-lancer-illusory-armaments-illusion-creators` |
| `phoenix` | Dying Light | catalogue only — research pending | — |
| `primal_beast` | Colossal | catalogue only — research pending | — |
| `puck` | Puckish | catalogue only — research pending | — |
| `pudge` | Flesh Heap | catalogue only — research pending | — |
| `pugna` | Oblivion Savant | catalogue only — research pending | — |
| `queenofpain` | Succubus | catalogue only — research pending | — |
| `rattletrap` | Armor Power | catalogue only — research pending | — |
| `razor` | Unstable Current | catalogue only — research pending | — |
| `riki` | Backstab | catalogue only — research pending | — |
| `ringmaster` | Dark Carnival Barker | catalogue only — research pending | — |
| `rubick` | Curiosity | catalogue only — research pending | — |
| `sandking` | Caustic Finale | rule registered | `sand-king-caustic-finale-burrowstrike` |
| `shadowdemon` | Menace | catalogue only — research pending | — |
| `shadowshaman` | Fowl Play | catalogue only — research pending | — |
| `shredder` | Exposure Therapy | catalogue only — research pending | — |
| `silencer` | Suffer In Silence | catalogue only — research pending | — |
| `skeletonking` | Vampiric Spirit | rule registered | `wraith-king-vampiric-spirit-reincarnation` |
| `skywrathmage` | Shield of the Scion | rule registered | `skywrath-shield-of-the-scion-magical-spell-damage` |
| `slardar` | Seaborn Sentinel | catalogue only — research pending | — |
| `slark` | Essence Shift | catalogue only — research pending | — |
| `snapfire` | Boomstick | catalogue only — research pending | — |
| `sniper` | Keen Scope | catalogue only — research pending | — |
| `spectre` | Desolate | catalogue only — research pending | — |
| `spiritbreaker` | Empowering Haste | catalogue only — research pending | — |
| `stormspirit` | Galvanized | catalogue only — research pending | — |
| `sven` | Wrath of God | catalogue only — research pending | — |
| `techies` | M.A.D. | catalogue only — research pending | — |
| `templarassassin` | Inner Peace | catalogue only — research pending | — |
| `terrorblade` | Dark Unity | rule registered | `terrorblade-dark-unity-all-created-illusions` |
| `tidehunter` | Leviathan's Catch | catalogue only — research pending | — |
| `tinker` | Eureka! | catalogue only — research pending | — |
| `tiny` | Insurmountable | catalogue only — research pending | — |
| `treant` | Nature's Guise | catalogue only — research pending | — |
| `trollwarlord` | Battle Stance | rule registered | `troll-warlord-battle-stance-whirling-axes` |
| `tusk` | Bitter Chill | catalogue only — research pending | — |
| `undying` | Ceaseless Dirge | catalogue only — research pending | — |
| `ursa` | Maul | catalogue only — research pending | — |
| `vengefulspirit` | Retribution | catalogue only — research pending | — |
| `venomancer` | Poison Sting | rule registered | `venomancer-poison-sting-plague-ward` |
| `viper` | Predator | catalogue only — research pending | — |
| `visage` | Silent as the Grave | rule registered | `visage-silent-as-the-grave-familiars` |
| `voidspirit` | Intrinsic Edge | catalogue only — research pending | — |
| `warlock` | Eldritch Summoning | catalogue only — research pending | — |
| `weaver` | Threads of Fate | catalogue only — research pending | — |
| `windrunner` | Tailwind | catalogue only — research pending | — |
| `winterwyvern` | Eldwurm's Edda | catalogue only — research pending | — |
| `wisp` | Equilibrium | catalogue only — research pending | — |
| `witchdoctor` | Gris-Gris | catalogue only — research pending | — |
| `zeus` | Static Field | rule registered | `zeus-static-field-ability-draft-lightning-spells` |

## Curated examples of abilities with partial mechanic facts

A partial fact may describe only an illusion source, a controlled summon or creep, a shared-resource interaction, an ability-granted adaptation, a special interaction, an upgrade, a damage component, a status effect, a cooldown exception, or a dependency. It does not certify the full ability. The manually maintained list below is a curated index, not the source used to compute the automated coverage count.

- `abaddon_aphotic_shield`
- `abaddon_borrowed_time`
- `antimage_counterspell`
- `axe_berserkers_call`
- `axe_counter_helix`
- `bane_fiends_grip`
- `bane_nightmare`
- `batrider_flamebreak`
- `beastmaster_summon_razorback`
- `bounty_hunter_shuriken_toss`
- `brewmaster_primal_split`
- `bristleback_bristleback`
- `bristleback_quill_spray`
- `broodmother_spawn_spiderlings`
- `chaos_knight_chaos_bolt`
- `chaos_knight_phantasm`
- `chen_holy_persuasion`
- `crystal_maiden_freezing_field`
- `dark_seer_wall_of_replica`
- `dark_willow_cursed_crown`
- `doom_bringer_devour`
- `drow_ranger_multishot`
- `earth_spirit_boulder_smash`
- `earth_spirit_geomagnetic_grip`
- `earth_spirit_magnetize`
- `earth_spirit_rolling_boulder`
- `earthshaker_fissure`
- `elder_titan_natural_order`
- `enchantress_enchant`
- `enigma_demonic_conversion`
- `faceless_void_time_walk`
- `furion_force_of_nature`
- `furion_sprout`
- `grimstroke_soul_chain`
- `gyrocopter_homing_missile`
- `hoodwink_sharpshooter`
- `invoker_forge_spirit_ad`
- `kunkka_torrent`
- `legion_commander_duel`
- `legion_commander_press_the_attack`
- `luna_eclipse`
- `lycan_summon_wolves`
- `medusa_mystic_snake`
- `mirana_arrow`
- `monkey_king_wukongs_command`
- `naga_siren_mirror_image`
- `oracle_fortunes_end`
- `pangolier_shield_crash`
- `phantom_lancer_doppelwalk`
- `phantom_lancer_juxtapose`
- `phantom_lancer_spirit_lance`
- `sandking_burrowstrike`
- `sandking_sand_storm`
- `shadow_demon_disruption`
- `shadow_shaman_shackles`
- `skeleton_king_bone_guard`
- `skeleton_king_reincarnation`
- `slardar_slithereen_crush`
- `spectre_dispersion`
- `spectre_shadow_step`
- `spirit_breaker_charge_of_darkness`
- `spirit_breaker_nether_strike`
- `terrorblade_conjure_image`
- `terrorblade_reflection`
- `tinker_rearm`
- `troll_warlord_whirling_axes_melee`
- `troll_warlord_whirling_axes_ranged`
- `undying_flesh_golem`
- `undying_tombstone`
- `ursa_earthshock`
- `vengefulspirit_command_aura`
- `venomancer_plague_ward`
- `venomancer_venomous_gale`
- `visage_summon_familiars`
- `warlock_rain_of_chaos`
- `winter_wyvern_cold_embrace`
- `zuus_arc_lightning`
- `zuus_heavenly_jump`
- `zuus_lightning_bolt`
- `zuus_thundergods_wrath`

Two additional entries in the mechanics source are explicitly outside the Ability Draft pool: `ringmaster_funhouse_mirror` and `morphling_morph`.

## Ability names still awaiting a curated mechanic fact

All names below exist in the current Ability Draft ability-tag dataset. They have not yet been given a dedicated mechanic fact in the curated registry.

```text
abaddon_death_coil, abaddon_frostmourne, abyssal_underlord_atrophy_aura
abyssal_underlord_dark_portal, abyssal_underlord_firestorm, abyssal_underlord_pit_of_malice, alchemist_acid_spray
alchemist_chemical_rage, alchemist_corrosive_weaponry, alchemist_unstable_concoction, ancient_apparition_chilling_touch
ancient_apparition_cold_feet, ancient_apparition_ice_blast, ancient_apparition_ice_vortex, antimage_blink
antimage_mana_break, antimage_mana_void, arc_warden_flux, arc_warden_magnetic_field
arc_warden_spark_wraith, axe_battle_hunger, axe_culling_blade
bane_brain_sap, bane_enfeeble, batrider_firefly, batrider_flaming_lasso
batrider_sticky_napalm, beastmaster_primal_roar, beastmaster_summon_raptor, beastmaster_wild_axes
bloodseeker_blood_bath, bloodseeker_bloodrage, bloodseeker_rupture, bloodseeker_thirst
bounty_hunter_jinada, bounty_hunter_track, bounty_hunter_wind_walk, brewmaster_cinder_brew
brewmaster_drunken_brawler, brewmaster_thunder_clap, bristleback_viscous_nasal_goo, bristleback_warpath
broodmother_incapacitating_bite, broodmother_insatiable_hunger, broodmother_spin_web, centaur_double_edge
centaur_hoof_stomp, centaur_return, centaur_stampede, chaos_knight_chaos_strike
chaos_knight_reality_rift, chen_divine_favor, chen_hand_of_god, chen_penitence
clinkz_death_pact, clinkz_searing_arrows, clinkz_strafe, clinkz_wind_walk
crystal_maiden_crystal_nova, crystal_maiden_frostbite, dark_seer_ion_shell, dark_seer_surge
dark_seer_vacuum, dark_willow_bramble_maze, dark_willow_shadow_realm, dark_willow_terrorize
dawnbreaker_celestial_hammer, dawnbreaker_fire_wreath, dawnbreaker_luminosity, dawnbreaker_solar_guardian
dazzle_nothl_projection, dazzle_poison_touch, dazzle_shadow_wave, dazzle_shallow_grave
death_prophet_carrion_swarm, death_prophet_exorcism, death_prophet_silence, death_prophet_spirit_siphon
disruptor_glimpse, disruptor_kinetic_field, disruptor_static_storm, disruptor_thunder_strike
doom_bringer_doom, doom_bringer_infernal_blade, doom_bringer_scorched_earth, dragon_knight_breathe_fire
dragon_knight_dragon_tail, dragon_knight_elder_dragon_form, dragon_knight_wyrms_wrath, drow_ranger_frost_arrows
drow_ranger_marksmanship, drow_ranger_wave_of_silence, earthshaker_aftershock, earthshaker_echo_slam
earthshaker_enchant_totem, elder_titan_ancestral_spirit, elder_titan_earth_splitter, elder_titan_echo_stomp
ember_spirit_fire_remnant, ember_spirit_flame_guard, ember_spirit_searing_chains, ember_spirit_sleight_of_fist
enchantress_impetus, enchantress_natures_attendants, enchantress_untouchable, enigma_black_hole
enigma_malefice, enigma_midnight_pulse, faceless_void_chronosphere, faceless_void_time_dilation
faceless_void_time_lock, furion_teleportation, furion_wrath_of_nature, grimstroke_dark_artistry
grimstroke_ink_creature, grimstroke_spirit_walk, gyrocopter_call_down, gyrocopter_flak_cannon
gyrocopter_rocket_barrage, hoodwink_acorn_shot, hoodwink_bushwhack, hoodwink_scurry
huskar_berserkers_blood, huskar_burning_spear, huskar_inner_fire, huskar_life_break
invoker_alacrity_ad, invoker_chaos_meteor_ad, invoker_cold_snap_ad, invoker_deafening_blast_ad
invoker_emp_ad, invoker_ghost_walk_ad, invoker_ice_wall_ad, invoker_sun_strike_ad
invoker_tornado_ad, jakiro_dual_breath, jakiro_ice_path, jakiro_liquid_fire
jakiro_liquid_ice, jakiro_macropyre, juggernaut_blade_dance, juggernaut_blade_fury
juggernaut_healing_ward, juggernaut_omni_slash, keeper_of_the_light_blinding_light, keeper_of_the_light_chakra_magic
keeper_of_the_light_illuminate, keeper_of_the_light_spirit_form, kez_echo_slash, kez_falcon_rush_ad
kez_grappling_claw, kez_kazurai_katana, kez_raptor_dance, kez_ravens_veil_ad
kez_shodo_sai_ad, kez_talon_toss_ad, kunkka_ghostship, kunkka_tidebringer
kunkka_x_marks_the_spot, largo_amphibian_rhapsody, largo_catchy_lick
largo_croak_of_genius, largo_frogstomp, legion_commander_moment_of_courage, legion_commander_overwhelming_odds
legion_commander_press_the_attack, leshrac_diabolic_edict, leshrac_lightning_storm, leshrac_pulse_nova
leshrac_split_earth, lich_chain_frost, lich_frost_nova, lich_frost_shield
lich_sinister_gaze, life_stealer_feast, life_stealer_infest, life_stealer_open_wounds
life_stealer_rage, lina_dragon_slave, lina_fiery_soul, lina_laguna_blade
lina_light_strike_array, lion_finger_of_death, lion_impale, lion_mana_drain
lion_voodoo, lone_druid_entangle, lone_druid_savage_roar, lone_druid_spirit_link
lone_druid_true_form, luna_lucent_beam, luna_lunar_orbit, luna_moon_glaive
lycan_feral_impulse, lycan_howl, lycan_shapeshift, magnataur_empower
magnataur_reverse_polarity, magnataur_shockwave, magnataur_skewer, marci_bodyguard
marci_companion_run, marci_grapple, marci_unleash, mars_arena_of_blood
mars_bulwark, mars_gods_rebuke, mars_spear, medusa_gorgon_grasp
medusa_split_shot, medusa_stone_gaze, meepo_earthbind, meepo_poof
meepo_ransack, mirana_invis, mirana_leap, mirana_starfall
monkey_king_boundless_strike, monkey_king_jingu_mastery, monkey_king_tree_dance, morphling_adaptive_strike_agi
morphling_waveform, muerta_dead_shot, muerta_gunslinger, muerta_pierce_the_veil
muerta_the_calling, naga_siren_ensnare, naga_siren_rip_tide, naga_siren_song_of_the_siren
necrolyte_death_pulse, necrolyte_ghost_shroud, necrolyte_heartstopper_aura, necrolyte_reapers_scythe
nevermore_dark_lord, nevermore_frenzy, nevermore_requiem, nevermore_shadowraze2
night_stalker_crippling_fear, night_stalker_darkness, night_stalker_midnight_feast, night_stalker_void
nyx_assassin_impale, nyx_assassin_jolt, nyx_assassin_spiked_carapace, nyx_assassin_vendetta
obsidian_destroyer_arcane_orb, obsidian_destroyer_astral_imprisonment, obsidian_destroyer_objurgation, obsidian_destroyer_sanity_eclipse
ogre_magi_bloodlust, ogre_magi_fireblast, ogre_magi_ignite, omniknight_guardian_angel
omniknight_hammer_of_purity, omniknight_martyr, omniknight_purification, oracle_false_promise
oracle_fates_edict, oracle_purifying_flames, pangolier_gyroshell
pangolier_lucky_shot, pangolier_swashbuckle, phantom_assassin_coup_de_grace, phantom_assassin_immaterial
phantom_assassin_phantom_strike, phantom_assassin_stifling_dagger, phantom_lancer_phantom_edge, phoenix_fire_spirits
phoenix_icarus_dive, phoenix_sun_ray, phoenix_supernova, primal_beast_onslaught
primal_beast_pulverize, primal_beast_trample, primal_beast_uproar, puck_dream_coil
puck_illusory_orb, puck_phase_shift, puck_waning_rift, pudge_dismember
pudge_flesh_heap, pudge_meat_hook, pudge_rot, pugna_decrepify
pugna_life_drain, pugna_nether_blast, pugna_nether_ward, queenofpain_blink
queenofpain_scream_of_pain, queenofpain_shadow_strike, queenofpain_sonic_wave, rattletrap_battery_assault
rattletrap_hookshot, rattletrap_power_cogs, rattletrap_rocket_flare, razor_eye_of_the_storm
razor_plasma_field, razor_static_link, razor_storm_surge, riki_backstab
riki_blink_strike, riki_smoke_screen, riki_tricks_of_the_trade, ringmaster_impalement
ringmaster_tame_the_beasts, ringmaster_the_box, ringmaster_wheel, rubick_arcane_supremacy
rubick_fade_bolt, rubick_telekinesis, sandking_epicenter
sandking_scorpion_strike, shadow_demon_demonic_purge, shadow_demon_disseminate, shadow_demon_shadow_poison
shadow_shaman_ether_shock, shadow_shaman_mass_serpent_ward, shadow_shaman_voodoo, shredder_chakram
shredder_reactive_armor, shredder_timber_chain, shredder_whirling_death, silencer_curse_of_the_silent
silencer_glaives_of_wisdom, silencer_global_silence, silencer_last_word, skeleton_king_hellfire_blast
skeleton_king_mortal_strike, skywrath_mage_ancient_seal, skywrath_mage_arcane_bolt, skywrath_mage_concussive_shot
skywrath_mage_mystic_flare, slardar_amplify_damage, slardar_bash, slardar_sprint
slark_dark_pact, slark_pounce, slark_saltwater_shiv, slark_shadow_dance
snapfire_firesnap_cookie, snapfire_lil_shredder, snapfire_mortimer_kisses, snapfire_scatterblast
sniper_assassinate, sniper_headshot, sniper_shrapnel, sniper_take_aim
spectre_haunt, spectre_spectral_dagger, spirit_breaker_bulldoze, spirit_breaker_greater_bash
storm_spirit_ball_lightning, storm_spirit_electric_vortex, storm_spirit_overload, storm_spirit_static_remnant
sven_gods_strength, sven_great_cleave, sven_storm_bolt, sven_warcry
techies_land_mines, techies_reactive_tazer, techies_sticky_bomb, techies_suicide
templar_assassin_meld, templar_assassin_psi_blades, templar_assassin_psionic_trap, templar_assassin_refraction
terrorblade_metamorphosis, terrorblade_sunder, tidehunter_anchor_smash, tidehunter_gush
tidehunter_kraken_shell, tidehunter_ravage, tinker_deploy_turrets, tinker_laser
tinker_march_of_the_machines, tiny_avalanche, tiny_grow, tiny_toss
tiny_tree_grab, treant_leech_seed, treant_living_armor, treant_natures_grasp
treant_overgrowth, troll_warlord_battle_trance, troll_warlord_berserkers_rage, troll_warlord_fervor
tusk_ice_shards, tusk_snowball, tusk_tag_team, tusk_walrus_punch
undying_decay, undying_soul_rip, ursa_enrage, ursa_fury_swipes
ursa_overpower, vengefulspirit_magic_missile, vengefulspirit_nether_swap, vengefulspirit_wave_of_terror
venomancer_noxious_plague, venomancer_snakebite, viper_corrosive_skin, viper_nethertoxin
viper_poison_attack, viper_viper_strike, visage_grave_chill, visage_gravekeepers_cloak
visage_soul_assumption, void_spirit_aether_remnant, void_spirit_astral_step, void_spirit_dissimilate
void_spirit_resonant_pulse, warlock_fatal_bonds, warlock_shadow_word, warlock_upheaval
weaver_geminate_attack, weaver_shukuchi, weaver_the_swarm, weaver_time_lapse
windrunner_focusfire, windrunner_powershot, windrunner_shackleshot, windrunner_windrun
winter_wyvern_arctic_burn, winter_wyvern_splinter_blast, winter_wyvern_winters_curse, wisp_overcharge
wisp_relocate, wisp_spirits, wisp_tether, witch_doctor_death_ward
witch_doctor_maledict, witch_doctor_paralyzing_cask, witch_doctor_voodoo_restoration
```


## Damage-event interaction foundation (7.42a)

The reviewed damage-event source set now includes Batrider's Firefly and Flamebreak, Jakiro's Dual Breath, Liquid Fire and Macropyre, Kunkka's Torrent, Sand King's Sand Storm, and Zeus's four direct magical damage spells. The source-attribution field is intentionally required by the interaction engine; generic DOT tags alone do not activate a rule.

The first pair rules are Sticky Napalm (eligible damage events from the ability owner against a Napalm-debuffed enemy) and Liquid Frost (eligible owner-sourced damage events against a Frost-debuffed enemy, with its Ability Draft unlock marked conditional). This is still a partial index, not an exhaustive audit of every periodic spell.


## Cross-ability interaction rules (7.42a)

- `batrider_sticky_napalm` reacts to verified source-attributed damage events from another ability; the target must already carry Sticky Napalm.
- `jakiro_macropyre` supplies the Ability Draft unlock for Liquid Frost; `jakiro_liquid_fire` must be among the drafter's own picks and Aghanim's Shard is a conditional requirement.
- These rules produce tooltip recommendations only. They are not a full live combat simulation and do not yet alter statistical ranking scores.
