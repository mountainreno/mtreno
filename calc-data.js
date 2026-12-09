/* MTreno cost estimator — job templates.
   Each job: inputs (what you measure), items (line items with a quantity formula and a default rate).
   Rates are "Standard" finish; Basic / Premium multiply materials (and premium labor a little).
   Your own saved prices (Settings → price book) replace these defaults by item key.
   v = the input values, e.g. v.wall, v.floor; yes/no inputs are true/false. */
window.MRR_CALC = (function () {
  const C = Math.ceil, R = n => Math.round(n * 100) / 100;
  const FIN = {basic: {label: 'Basic', mat: 0.8, lab: 1}, standard: {label: 'Standard', mat: 1, lab: 1}, premium: {label: 'Premium', mat: 1.6, lab: 1.15}};
  const HW = 'https://www.homewyse.com/services/';
  const jobs = [
    {id: 'shower', name: 'Tile shower', icon: '🚿', area: 'wall', kw: ['shower', 'tile'],
     market: [['Shower tile', HW + 'cost_to_install_wall_tile.html'], ['Shower pan', HW + 'cost_to_install_shower_pan.html'], ['Glass enclosure', HW + 'cost_to_install_shower_enclosures.html']],
     inputs: [{k: 'wall', label: 'Wall tile area', unit: 'sq ft', def: 90}, {k: 'floor', label: 'Shower floor', unit: 'sq ft', def: 15}, {k: 'niche', label: 'Niches', unit: 'ea', def: 1},
       {k: 'valve', label: 'Replace valve', type: 'yes', def: true}, {k: 'door', label: 'Glass door', type: 'yes', def: true}, {k: 'bench', label: 'Bench', type: 'yes', def: false}],
     items: [
      {key: 'sh_demo', cat: 'Labor', desc: 'Demo existing shower & haul-off', unit: 'job', rate: 950, q: () => 1, notes: 'Remove tile, pan and backer board down to studs\nHaul away debris'},
      {key: 'sh_valve', cat: 'Labor', desc: 'Replace shower valve & set trim', unit: 'job', rate: 450, q: () => 1, when: v => v.valve},
      {key: 'sh_wp', cat: 'Labor', desc: 'Backer board & waterproofing (walls + floor)', unit: 'sq ft', rate: 5.5, q: v => v.wall + v.floor, notes: 'Seams and corners sealed\n24-hour flood test'},
      {key: 'sh_pan', cat: 'Labor', desc: 'Build shower pan, slope to drain', unit: 'job', rate: 650, q: () => 1},
      {key: 'sh_tw', cat: 'Labor', desc: 'Install wall tile', unit: 'sq ft', rate: 11, q: v => v.wall},
      {key: 'sh_tf', cat: 'Labor', desc: 'Install shower floor tile', unit: 'sq ft', rate: 16, q: v => v.floor},
      {key: 'sh_niche', cat: 'Labor', desc: 'Build & tile shower niche', unit: 'ea', rate: 225, q: v => v.niche},
      {key: 'sh_bench', cat: 'Labor', desc: 'Build & tile shower bench', unit: 'ea', rate: 550, q: () => 1, when: v => v.bench},
      {key: 'sh_glass', cat: 'Labor', desc: 'Install glass shower door', unit: 'job', rate: 300, q: () => 1, when: v => v.door},
      {key: 'sh_fin', cat: 'Labor', desc: 'Grout, seal, caulk & final clean', unit: 'job', rate: 250, q: () => 1},
      {key: 'sh_m_tile', cat: 'Material', desc: 'Wall & floor tile (incl. 10% waste)', unit: 'sq ft', rate: 5, q: v => C((v.wall + v.floor) * 1.1)},
      {key: 'sh_m_wp', cat: 'Material', desc: 'Backer board, waterproofing membrane & seam tape', unit: 'sq ft', rate: 2.75, q: v => v.wall + v.floor, fin: 0},
      {key: 'sh_m_set', cat: 'Material', desc: 'Thinset, grout, sealer & tile edge trim', unit: 'sq ft', rate: 1.75, q: v => v.wall + v.floor, fin: 0},
      {key: 'sh_m_drain', cat: 'Material', desc: 'Shower drain kit', unit: 'ea', rate: 180, q: () => 1},
      {key: 'sh_m_valve', cat: 'Material', desc: 'Shower valve & trim kit', unit: 'ea', rate: 250, q: () => 1, when: v => v.valve},
      {key: 'sh_m_glass', cat: 'Material', desc: 'Frameless glass shower door', unit: 'ea', rate: 800, q: () => 1, when: v => v.door},
      {key: 'sh_m_dump', cat: 'Material', desc: 'Disposal / dump fees', unit: 'lot', rate: 150, q: () => 1, fin: 0}]},

    {id: 'bath', name: 'Bathroom remodel', icon: '🛁', area: 'floor', kw: ['bath', 'vanity', 'toilet'],
     market: [['Bathroom remodel', 'https://www.homewyse.com/project_costs/cost_of_bathroom_remodel.html'], ['Bathroom floor tile', HW + 'cost_to_install_bathroom_floor_tile.html'], ['Wall tile', HW + 'cost_to_install_wall_tile.html']],
     inputs: [{k: 'floor', label: 'Bathroom floor', unit: 'sq ft', def: 45}, {k: 'wall', label: 'Shower / tub wall tile', unit: 'sq ft', def: 80},
       {k: 'vanity', label: 'Vanity width', type: 'select', opts: [['36', '36"'], ['48', '48"'], ['60', '60" double']], def: '36'},
       {k: 'toilet', label: 'New toilet', type: 'yes', def: true}, {k: 'fan', label: 'Exhaust fan', type: 'yes', def: true}, {k: 'paint', label: 'Paint walls & ceiling', type: 'yes', def: true}],
     items: [
      {key: 'ba_demo', cat: 'Labor', desc: 'Demo bathroom & haul-off', unit: 'job', rate: 1200, q: () => 1, notes: 'Remove vanity, toilet, flooring and shower/tub surround\nProtect adjacent areas'},
      {key: 'ba_plumb', cat: 'Labor', desc: 'Plumbing: valve, drains & supply adjustments', unit: 'job', rate: 650, q: () => 1},
      {key: 'ba_wp', cat: 'Labor', desc: 'Backer board & waterproofing at shower/tub walls', unit: 'sq ft', rate: 5.5, q: v => v.wall},
      {key: 'ba_tw', cat: 'Labor', desc: 'Install shower/tub wall tile', unit: 'sq ft', rate: 11, q: v => v.wall},
      {key: 'ba_fprep', cat: 'Labor', desc: 'Floor prep & underlayment', unit: 'sq ft', rate: 3, q: v => v.floor},
      {key: 'ba_tf', cat: 'Labor', desc: 'Install floor tile', unit: 'sq ft', rate: 9, q: v => v.floor},
      {key: 'ba_van', cat: 'Labor', desc: 'Install vanity, top, faucet & drain', unit: 'ea', rate: 375, q: () => 1},
      {key: 'ba_toil', cat: 'Labor', desc: 'Set toilet', unit: 'ea', rate: 225, q: () => 1},
      {key: 'ba_fan', cat: 'Labor', desc: 'Install bath exhaust fan, ducted outside', unit: 'ea', rate: 250, q: () => 1, when: v => v.fan},
      {key: 'ba_paint', cat: 'Labor', desc: 'Paint bathroom walls & ceiling', unit: 'job', rate: 450, q: () => 1, when: v => v.paint},
      {key: 'ba_acc', cat: 'Labor', desc: 'Install mirror, accessories, trim & final clean', unit: 'job', rate: 300, q: () => 1},
      {key: 'ba_m_tile', cat: 'Material', desc: 'Wall & floor tile (incl. 10% waste)', unit: 'sq ft', rate: 4.5, q: v => C((v.wall + v.floor) * 1.1)},
      {key: 'ba_m_set', cat: 'Material', desc: 'Backer, waterproofing, thinset & grout', unit: 'sq ft', rate: 3.5, q: v => v.wall + v.floor, fin: 0},
      {key: 'ba_m_van', cat: 'Material', desc: 'Vanity with top', unit: 'ea', rate: 550, q: () => 1, rateBy: v => ({36: 550, 48: 850, 60: 1250})[v.vanity]},
      {key: 'ba_m_fauc', cat: 'Material', desc: 'Faucet, drain & supply lines', unit: 'lot', rate: 200, q: () => 1},
      {key: 'ba_m_valve', cat: 'Material', desc: 'Shower/tub valve & trim kit', unit: 'ea', rate: 250, q: () => 1},
      {key: 'ba_m_toil', cat: 'Material', desc: 'Toilet, wax ring & supply', unit: 'ea', rate: 320, q: () => 1, when: v => v.toilet},
      {key: 'ba_m_fan', cat: 'Material', desc: 'Bath fan, duct & wall cap', unit: 'ea', rate: 160, q: () => 1, when: v => v.fan},
      {key: 'ba_m_paint', cat: 'Material', desc: 'Paint & supplies', unit: 'lot', rate: 90, q: () => 1, when: v => v.paint},
      {key: 'ba_m_acc', cat: 'Material', desc: 'Mirror & bath accessories', unit: 'lot', rate: 200, q: () => 1},
      {key: 'ba_m_dump', cat: 'Material', desc: 'Disposal / dump fees', unit: 'lot', rate: 175, q: () => 1, fin: 0}]},

    {id: 'basement', name: 'Basement finish', icon: '🏠', area: 'area', kw: ['basement'],
     market: [['Frame walls', HW + 'cost_to_frame_basement_walls.html'], ['Insulate walls', HW + 'cost_to_insulate_basement_walls.html'], ['Finish basement guide', 'https://www.homewyse.com/projects/finish_basement.html']],
     inputs: [{k: 'area', label: 'Finished area', unit: 'sq ft', def: 650}, {k: 'perim', label: 'Outside wall length', unit: 'LF', def: 110}, {k: 'int', label: 'New interior walls', unit: 'LF', def: 60},
       {k: 'doors', label: 'Interior doors', unit: 'ea', def: 3}, {k: 'egress', label: 'New egress windows', unit: 'ea', def: 0}, {k: 'paint', label: 'Paint walls & ceilings', type: 'yes', def: true}],
     items: [
      {key: 'bs_frame', cat: 'Labor', desc: 'Frame outside walls, 2x4 w/ PT bottom plate', unit: 'LF', rate: 14, q: v => v.perim, notes: 'Includes fireblocking'},
      {key: 'bs_int', cat: 'Labor', desc: 'Frame interior walls & door openings', unit: 'LF', rate: 18, q: v => v.int},
      {key: 'bs_foam', cat: 'Labor', desc: 'Rigid foam on foundation walls, seams taped', unit: 'sq ft', rate: 1.25, q: v => v.perim * 8},
      {key: 'bs_batt', cat: 'Labor', desc: 'Batt insulation in walls', unit: 'sq ft', rate: 0.7, q: v => (v.perim + v.int) * 8},
      {key: 'bs_circ', cat: 'Labor', desc: 'Electrical: new circuits to panel', unit: 'ea', rate: 275, q: v => Math.max(2, C(v.area / 250))},
      {key: 'bs_cans', cat: 'Labor', desc: 'Electrical: recessed LED lights', unit: 'ea', rate: 85, q: v => C(v.area / 55)},
      {key: 'bs_rec', cat: 'Labor', desc: 'Electrical: receptacles', unit: 'ea', rate: 75, q: v => C((v.perim + v.int) / 10)},
      {key: 'bs_sw', cat: 'Labor', desc: 'Electrical: switches', unit: 'ea', rate: 70, q: v => v.doors + 2},
      {key: 'bs_smoke', cat: 'Labor', desc: 'Hardwired smoke/CO alarms', unit: 'ea', rate: 75, q: v => Math.max(1, v.doors)},
      {key: 'bs_egress', cat: 'Labor', desc: 'Egress window: excavate, saw-cut, install & well', unit: 'ea', rate: 1200, q: v => v.egress, notes: 'Dig to below new sill\nCut foundation, install window and well\nDrain rock, flashing & backfill'},
      {key: 'bs_hang', cat: 'Labor', desc: 'Hang drywall: walls + ceilings', unit: 'sq ft', rate: 0.75, q: v => C((v.perim + v.int * 2) * 8 + v.area)},
      {key: 'bs_tape', cat: 'Labor', desc: 'Tape & finish drywall', unit: 'sq ft', rate: 0.85, q: v => C((v.perim + v.int * 2) * 8 + v.area)},
      {key: 'bs_tex', cat: 'Labor', desc: 'Texture walls & ceilings', unit: 'sq ft', rate: 0.45, q: v => C((v.perim + v.int * 2) * 8 + v.area)},
      {key: 'bs_paint', cat: 'Labor', desc: 'Prime & paint walls and ceilings', unit: 'sq ft', rate: 0.9, q: v => C((v.perim + v.int * 2) * 8 + v.area), when: v => v.paint},
      {key: 'bs_doors', cat: 'Labor', desc: 'Hang prehung interior doors w/ hardware & casing', unit: 'ea', rate: 175, q: v => v.doors},
      {key: 'bs_base', cat: 'Labor', desc: 'Install baseboard', unit: 'LF', rate: 2.25, q: v => v.perim + v.int * 2},
      {key: 'bs_clean', cat: 'Labor', desc: 'Final cleanup', unit: 'job', rate: 350, q: () => 1},
      {key: 'bs_m_frame', cat: 'Material', desc: 'Framing lumber, PT plates, anchors & fasteners', unit: 'LF', rate: 9, q: v => v.perim + v.int, fin: 0},
      {key: 'bs_m_foam', cat: 'Material', desc: '1" XPS rigid foam board, 4x8', unit: 'sheet', rate: 38, q: v => C(v.perim * 8 / 32 * 1.05), fin: 0},
      {key: 'bs_m_batt', cat: 'Material', desc: 'Batt insulation (incl. sound batts)', unit: 'sq ft', rate: 0.55, q: v => (v.perim + v.int) * 8, fin: 0},
      {key: 'bs_m_cans', cat: 'Material', desc: 'LED wafer recessed lights', unit: 'ea', rate: 22, q: v => C(v.area / 55)},
      {key: 'bs_m_elec', cat: 'Material', desc: 'Wire, boxes, devices, plates & breakers', unit: 'lot', rate: 18, q: v => C(v.area / 55) + C((v.perim + v.int) / 10) + v.doors + 2, fin: 0},
      {key: 'bs_m_smoke', cat: 'Material', desc: 'Hardwired smoke/CO alarms', unit: 'ea', rate: 45, q: v => Math.max(1, v.doors), fin: 0},
      {key: 'bs_m_dw', cat: 'Material', desc: '1/2" drywall, 4x8', unit: 'sheet', rate: 14, q: v => C(((v.perim + v.int * 2) * 8 + v.area) / 32 * 1.1), fin: 0},
      {key: 'bs_m_mud', cat: 'Material', desc: 'Joint compound, tape, bead & screws', unit: 'sq ft', rate: 0.15, q: v => C((v.perim + v.int * 2) * 8 + v.area), fin: 0},
      {key: 'bs_m_paint', cat: 'Material', desc: 'Primer, paint & supplies', unit: 'sq ft', rate: 0.3, q: v => C((v.perim + v.int * 2) * 8 + v.area), when: v => v.paint},
      {key: 'bs_m_doors', cat: 'Material', desc: 'Prehung door, hardware & casing', unit: 'ea', rate: 255, q: v => v.doors},
      {key: 'bs_m_base', cat: 'Material', desc: 'Baseboard, primed MDF', unit: 'LF', rate: 1.4, q: v => C((v.perim + v.int * 2) * 1.1)},
      {key: 'bs_m_egress', cat: 'Material', desc: 'Egress window, well, cover, drain rock & flashing', unit: 'ea', rate: 1450, q: v => v.egress},
      {key: 'bs_m_dump', cat: 'Material', desc: 'Dumpster / disposal', unit: 'lot', rate: 450, q: () => 1, fin: 0}]},

    {id: 'paintin', name: 'Interior painting', icon: '🎨', area: 'area', kw: ['paint', 'texture'],
     market: [['Paint rooms', HW + 'cost_to_paint_rooms.html'], ['Paint ceiling', HW + 'cost_to_paint_ceiling.html']],
     inputs: [{k: 'area', label: 'Floor area of rooms', unit: 'sq ft', def: 1200}, {k: 'h', label: 'Ceiling height', type: 'select', opts: [['8', '8 ft'], ['9', '9 ft'], ['10', '10 ft'], ['12', 'Vaulted / 12 ft']], def: '8'},
       {k: 'ceil', label: 'Paint ceilings', type: 'yes', def: true}, {k: 'trim', label: 'Baseboard / trim', unit: 'LF', def: 0}, {k: 'doors', label: 'Doors (both sides)', unit: 'ea', def: 0}],
     items: [
      {key: 'pi_prep', cat: 'Labor', desc: 'Prep: move & cover furniture, patch, caulk, mask', unit: 'sq ft', rate: 0.35, q: v => v.area},
      {key: 'pi_walls', cat: 'Labor', desc: 'Paint walls, 2 coats', unit: 'sq ft', rate: 1.35, q: v => C(v.area * 2.8 * (+v.h) / 8), notes: 'Wall area estimated from floor area and ceiling height'},
      {key: 'pi_ceil', cat: 'Labor', desc: 'Paint ceilings', unit: 'sq ft', rate: 1.1, q: v => v.area, when: v => v.ceil},
      {key: 'pi_trim', cat: 'Labor', desc: 'Paint baseboard & trim', unit: 'LF', rate: 1.75, q: v => v.trim},
      {key: 'pi_doors', cat: 'Labor', desc: 'Paint doors (both sides) & jambs', unit: 'ea', rate: 85, q: v => v.doors},
      {key: 'pi_m_paint', cat: 'Material', desc: 'Wall & ceiling paint, 2 coats', unit: 'gal', rate: 45, q: v => C((v.area * 2.8 * (+v.h) / 8 + (v.ceil ? v.area : 0)) * 2 / 350)},
      {key: 'pi_m_trim', cat: 'Material', desc: 'Trim & door enamel', unit: 'gal', rate: 60, q: v => (v.trim || v.doors) ? Math.max(1, C(v.trim / 300 + v.doors / 6)) : 0},
      {key: 'pi_m_sup', cat: 'Material', desc: 'Primer, caulk, patch, tape, plastic & rollers', unit: 'lot', rate: 0.12, q: v => v.area, fin: 0}]},

    {id: 'paintex', name: 'Exterior painting', icon: '🏡', area: 'wall', kw: ['exterior', 'paint', 'fascia', 'soffit', 'siding'],
     market: [['Paint house exterior', HW + 'cost_to_paint_house_exterior.html'], ['Paint exterior trim', HW + 'cost_to_paint_exterior_trim.html'], ['Two-story house', HW + 'cost_to_paint_two_story_house.html']],
     inputs: [{k: 'wall', label: 'Siding area to paint', unit: 'sq ft', def: 1900}, {k: 'trim', label: 'Fascia, soffit & trim', unit: 'LF', def: 220},
       {k: 'doors', label: 'Exterior doors', unit: 'ea', def: 2}, {k: 'stories', label: 'Stories', type: 'select', opts: [['1', '1 story'], ['2', '2 story']], def: '1'}],
     items: [
      {key: 'pe_wash', cat: 'Labor', desc: 'Power wash, scrape & spot prime', unit: 'sq ft', rate: 0.35, q: v => v.wall},
      {key: 'pe_caulk', cat: 'Labor', desc: 'Caulk gaps, mask windows & protect landscaping', unit: 'job', rate: 350, q: () => 1},
      {key: 'pe_body', cat: 'Labor', desc: 'Paint siding, 2 coats', unit: 'sq ft', rate: 1.45, q: v => v.wall, rateBy: v => v.stories === '2' ? 1.75 : 1.45},
      {key: 'pe_trim', cat: 'Labor', desc: 'Paint fascia, soffit & trim', unit: 'LF', rate: 2.25, q: v => v.trim},
      {key: 'pe_doors', cat: 'Labor', desc: 'Paint exterior doors', unit: 'ea', rate: 125, q: v => v.doors},
      {key: 'pe_m_paint', cat: 'Material', desc: 'Exterior paint, 2 coats', unit: 'gal', rate: 55, q: v => C(v.wall * 2 / 250)},
      {key: 'pe_m_trim', cat: 'Material', desc: 'Trim & door paint', unit: 'gal', rate: 60, q: v => Math.max(1, C(v.trim / 150 + v.doors / 4))},
      {key: 'pe_m_sup', cat: 'Material', desc: 'Primer, caulk, tape, plastic & supplies', unit: 'lot', rate: 0.12, q: v => v.wall, fin: 0}]},

    {id: 'lvp', name: 'LVP flooring', icon: '🪵', area: 'area', kw: ['flooring', 'lvp', 'floor'],
     market: [['Vinyl plank flooring', HW + 'cost_to_install_vinyl_tile_flooring.html'], ['Laminate flooring', HW + 'cost_to_install_laminate_flooring.html']],
     inputs: [{k: 'area', label: 'Floor area', unit: 'sq ft', def: 500}, {k: 'base', label: 'Baseboard', unit: 'LF', def: 180},
       {k: 'old', label: 'Remove existing', type: 'select', opts: [['none', 'Nothing'], ['carpet', 'Carpet'], ['vinyl', 'Vinyl / laminate'], ['tile', 'Tile']], def: 'carpet'},
       {k: 'trans', label: 'Transitions', unit: 'ea', def: 3}, {k: 'steps', label: 'Stair treads', unit: 'ea', def: 0}],
     items: [
      {key: 'fl_rem', cat: 'Labor', desc: 'Remove & dispose of existing flooring', unit: 'sq ft', rate: 0.6, q: v => v.old === 'none' ? 0 : v.area, rateBy: v => ({carpet: 0.6, vinyl: 0.9, tile: 2.25})[v.old] || 0.6},
      {key: 'fl_prep', cat: 'Labor', desc: 'Floor prep: scrape, patch & level low spots', unit: 'sq ft', rate: 0.5, q: v => v.area},
      {key: 'fl_inst', cat: 'Labor', desc: 'Install LVP flooring', unit: 'sq ft', rate: 2.25, q: v => v.area},
      {key: 'fl_base', cat: 'Labor', desc: 'Install baseboard, fill & caulk', unit: 'LF', rate: 2.25, q: v => v.base},
      {key: 'fl_trans', cat: 'Labor', desc: 'Install transitions', unit: 'ea', rate: 35, q: v => v.trans},
      {key: 'fl_steps', cat: 'Labor', desc: 'Install stair treads & nosing', unit: 'ea', rate: 85, q: v => v.steps},
      {key: 'fl_m_lvp', cat: 'Material', desc: 'LVP flooring (incl. 10% waste)', unit: 'sq ft', rate: 2.8, q: v => C(v.area * 1.1)},
      {key: 'fl_m_ul', cat: 'Material', desc: 'Underlayment, leveler & adhesive', unit: 'sq ft', rate: 0.45, q: v => v.area, fin: 0},
      {key: 'fl_m_base', cat: 'Material', desc: 'Baseboard, primed MDF', unit: 'LF', rate: 1.4, q: v => C(v.base * 1.1)},
      {key: 'fl_m_trans', cat: 'Material', desc: 'Transition strips', unit: 'ea', rate: 35, q: v => v.trans},
      {key: 'fl_m_steps', cat: 'Material', desc: 'Stair treads & nosing', unit: 'ea', rate: 55, q: v => v.steps},
      {key: 'fl_m_dump', cat: 'Material', desc: 'Disposal / dump fees', unit: 'lot', rate: 150, q: v => v.old === 'none' ? 0 : 1, fin: 0}]},

    {id: 'deck', name: 'Deck', icon: '🌲', area: 'area', kw: ['deck', 'railing'],
     market: [['Wood decking', HW + 'cost_to_install_wood_decking.html'], ['Composite decking', HW + 'cost_to_install_synthetic_decking.html'], ['Stain deck', HW + 'cost_to_stain_deck.html']],
     inputs: [{k: 'area', label: 'Deck area', unit: 'sq ft', def: 300}, {k: 'rail', label: 'Railing', unit: 'LF', def: 40}, {k: 'steps', label: 'Stair steps', unit: 'ea', def: 4},
       {k: 'mat', label: 'Decking', type: 'select', opts: [['pt', 'Pressure-treated'], ['cedar', 'Cedar'], ['comp', 'Composite']], def: 'pt'}, {k: 'demo', label: 'Tear off old deck', type: 'yes', def: false}],
     items: [
      {key: 'dk_demo', cat: 'Labor', desc: 'Tear off existing deck & haul-off', unit: 'sq ft', rate: 2.5, q: v => v.demo ? v.area : 0},
      {key: 'dk_foot', cat: 'Labor', desc: 'Dig & pour footings', unit: 'ea', rate: 110, q: v => C(v.area / 40)},
      {key: 'dk_frame', cat: 'Labor', desc: 'Frame deck: ledger, beams, joists & hangers', unit: 'sq ft', rate: 7.5, q: v => v.area, notes: 'Ledger flashed and lag-bolted to house\nJoist tape on framing'},
      {key: 'dk_boards', cat: 'Labor', desc: 'Install decking', unit: 'sq ft', rate: 4.5, q: v => v.area, rateBy: v => v.mat === 'comp' ? 5.5 : 4.5},
      {key: 'dk_rail', cat: 'Labor', desc: 'Build & install railing', unit: 'LF', rate: 28, q: v => v.rail},
      {key: 'dk_stairs', cat: 'Labor', desc: 'Build stairs', unit: 'step', rate: 120, q: v => v.steps},
      {key: 'dk_m_frame', cat: 'Material', desc: 'Framing lumber, hangers, ledger bolts & joist tape', unit: 'sq ft', rate: 6.5, q: v => v.area, fin: 0},
      {key: 'dk_m_boards', cat: 'Material', desc: 'Decking boards & screws (incl. 10% waste)', unit: 'sq ft', rate: 4.25, q: v => C(v.area * 1.1), rateBy: v => ({pt: 4.25, cedar: 7.5, comp: 11})[v.mat]},
      {key: 'dk_m_rail', cat: 'Material', desc: 'Railing posts, rails & balusters', unit: 'LF', rate: 22, q: v => v.rail, rateBy: v => ({pt: 22, cedar: 32, comp: 55})[v.mat]},
      {key: 'dk_m_stairs', cat: 'Material', desc: 'Stair stringers & treads', unit: 'step', rate: 45, q: v => v.steps},
      {key: 'dk_m_conc', cat: 'Material', desc: 'Concrete, tubes & post bases', unit: 'ea', rate: 45, q: v => C(v.area / 40), fin: 0},
      {key: 'dk_m_dump', cat: 'Material', desc: 'Disposal / dump fees', unit: 'lot', rate: 250, q: v => v.demo ? 1 : 0, fin: 0}]},

    {id: 'drywall', name: 'Drywall / water damage', icon: '💧', area: 'dw', kw: ['drywall', 'water', 'damage', 'repair'],
     market: [['Drywall repair', HW + 'cost_to_repair_drywall.html'], ['Paint wall', HW + 'cost_to_paint_wall.html']],
     inputs: [{k: 'dw', label: 'Drywall to replace', unit: 'sq ft', def: 120}, {k: 'paint', label: 'Wall area to paint', unit: 'sq ft', def: 300}, {k: 'base', label: 'Baseboard to replace', unit: 'LF', def: 0},
       {k: 'ins', label: 'Replace insulation', type: 'yes', def: true}, {k: 'tex', label: 'Match texture', type: 'yes', def: true}],
     items: [
      {key: 'dw_rem', cat: 'Labor', desc: 'Remove damaged drywall & dispose', unit: 'sq ft', rate: 1.25, q: v => v.dw, notes: 'Check framing for moisture before closing up'},
      {key: 'dw_ins', cat: 'Labor', desc: 'Replace wall insulation', unit: 'sq ft', rate: 0.9, q: v => v.ins ? v.dw : 0},
      {key: 'dw_hang', cat: 'Labor', desc: 'Hang, tape & finish new drywall', unit: 'sq ft', rate: 3.25, q: v => v.dw},
      {key: 'dw_tex', cat: 'Labor', desc: 'Match existing texture', unit: 'sq ft', rate: 1, q: v => v.tex ? v.dw : 0},
      {key: 'dw_paint', cat: 'Labor', desc: 'Prime & paint (corner to corner)', unit: 'sq ft', rate: 1.3, q: v => v.paint},
      {key: 'dw_base', cat: 'Labor', desc: 'Install baseboard', unit: 'LF', rate: 2.5, q: v => v.base},
      {key: 'dw_m_dw', cat: 'Material', desc: 'Drywall, mud, tape & screws', unit: 'sq ft', rate: 0.9, q: v => v.dw, fin: 0},
      {key: 'dw_m_ins', cat: 'Material', desc: 'Insulation', unit: 'sq ft', rate: 0.75, q: v => v.ins ? v.dw : 0, fin: 0},
      {key: 'dw_m_paint', cat: 'Material', desc: 'Primer & paint', unit: 'sq ft', rate: 0.35, q: v => v.paint},
      {key: 'dw_m_base', cat: 'Material', desc: 'Baseboard', unit: 'LF', rate: 1.4, q: v => C(v.base * 1.1)},
      {key: 'dw_m_dump', cat: 'Material', desc: 'Disposal', unit: 'lot', rate: 75, q: () => 1, fin: 0}]},

    {id: 'backsplash', name: 'Kitchen backsplash', icon: '🧱', area: 'area', kw: ['backsplash', 'kitchen'],
     market: [['Tile backsplash', HW + 'cost_to_install_tile_backsplash.html'], ['Kitchen backsplash', HW + 'cost_to_install_kitchen_backsplash.html']],
     inputs: [{k: 'area', label: 'Backsplash area', unit: 'sq ft', def: 30}, {k: 'outlets', label: 'Outlets / switches', unit: 'ea', def: 3}, {k: 'old', label: 'Remove old backsplash', type: 'yes', def: false}],
     items: [
      {key: 'bk_rem', cat: 'Labor', desc: 'Remove old backsplash & repair wall', unit: 'sq ft', rate: 5, q: v => v.old ? v.area : 0},
      {key: 'bk_inst', cat: 'Labor', desc: 'Install backsplash tile, grout & seal', unit: 'sq ft', rate: 18, q: v => v.area, notes: 'Protect counters and appliances\nCaulk at countertop'},
      {key: 'bk_out', cat: 'Labor', desc: 'Outlet box extenders & reset devices', unit: 'ea', rate: 25, q: v => v.outlets},
      {key: 'bk_m_tile', cat: 'Material', desc: 'Backsplash tile (incl. 15% waste)', unit: 'sq ft', rate: 9, q: v => C(v.area * 1.15)},
      {key: 'bk_m_set', cat: 'Material', desc: 'Thinset, grout, edge trim & sealer', unit: 'sq ft', rate: 2.5, q: v => v.area, fin: 0},
      {key: 'bk_m_ext', cat: 'Material', desc: 'Outlet box extenders', unit: 'ea', rate: 8, q: v => v.outlets, fin: 0}]},

    {id: 'trim', name: 'Doors & trim', icon: '🚪', area: null, kw: ['door', 'trim', 'baseboard'],
     market: [['Install interior door', HW + 'cost_to_install_interior_door.html'], ['Install door trim', HW + 'cost_to_install_door_trim.html']],
     inputs: [{k: 'doors', label: 'Interior doors', unit: 'ea', def: 4}, {k: 'base', label: 'Baseboard', unit: 'LF', def: 200}, {k: 'win', label: 'Windows to trim', unit: 'ea', def: 0}, {k: 'rem', label: 'Remove old doors & trim', type: 'yes', def: true}],
     items: [
      {key: 'tr_rem', cat: 'Labor', desc: 'Remove old doors, casing & baseboard', unit: 'ea', rate: 40, q: v => v.rem ? v.doors + C(v.base / 50) : 0},
      {key: 'tr_door', cat: 'Labor', desc: 'Hang prehung interior door w/ hardware', unit: 'ea', rate: 175, q: v => v.doors},
      {key: 'tr_case', cat: 'Labor', desc: 'Install door casing (both sides)', unit: 'ea', rate: 85, q: v => v.doors},
      {key: 'tr_base', cat: 'Labor', desc: 'Install baseboard', unit: 'LF', rate: 2.25, q: v => v.base},
      {key: 'tr_win', cat: 'Labor', desc: 'Trim out windows (returns, stool & casing)', unit: 'ea', rate: 175, q: v => v.win},
      {key: 'tr_fill', cat: 'Labor', desc: 'Fill nail holes & caulk, ready for paint', unit: 'job', rate: 150, q: () => 1},
      {key: 'tr_m_door', cat: 'Material', desc: 'Prehung interior door', unit: 'ea', rate: 175, q: v => v.doors},
      {key: 'tr_m_hw', cat: 'Material', desc: 'Door hardware', unit: 'ea', rate: 35, q: v => v.doors},
      {key: 'tr_m_case', cat: 'Material', desc: 'Door casing', unit: 'set', rate: 45, q: v => v.doors},
      {key: 'tr_m_base', cat: 'Material', desc: 'Baseboard, primed MDF', unit: 'LF', rate: 1.4, q: v => C(v.base * 1.1)},
      {key: 'tr_m_win', cat: 'Material', desc: 'Window stool & trim', unit: 'ea', rate: 40, q: v => v.win},
      {key: 'tr_m_sup', cat: 'Material', desc: 'Nails, caulk, filler & shims', unit: 'lot', rate: 60, q: () => 1, fin: 0}]}
  ];
  // Build line items for a job. book = your saved prices {key: rate}. over = edits in the calculator {key: {q, r, off}}
  function build(job, v, fin, book, over) {
    const f = FIN[fin] || FIN.standard; book = book || {}; over = over || {};
    return job.items.filter(it => !it.when || it.when(v)).map(it => {
      const def = it.rateBy ? (it.rateBy(v) ?? it.rate) : it.rate, bk = it.key + (it.rateBy ? '@' + def : '');
      const o = over[it.key] || {}, base = book[bk] != null ? +book[bk] : def;
      const mult = it.cat === 'Material' ? (it.fin === 0 ? 1 : f.mat) : f.lab;
      const qty = o.q != null ? +o.q : R(Math.max(0, it.q(v) || 0)), rate = o.r != null ? +o.r : R(base * mult);
      return {key: it.key, bk, cat: it.cat, desc: it.desc, unit: it.unit, qty, rate, notes: it.notes || '', on: !o.off && qty > 0, def, base, mult, saved: book[bk] != null};
    });
  }
  return {jobs, FIN, build};
})();
