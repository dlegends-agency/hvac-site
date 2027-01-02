import type { FaqItem } from "./faq";

export interface ServiceLocation {
  slug: string;
  name: string;
  state: string;
  type: "state" | "city";
  /** Landing page path, e.g. "/hvac-contractor-austin". */
  path: string;
  /** Short, factual local context used on the landing page. Keep it general and accurate. */
  context: string;
  /** Optional custom meta title and description for the location page. */
  metaTitle?: string;
  metaDescription?: string;
  /** Optional opening lead paragraph tailored to this city's homeowners. */
  heroLead?: string;
  /** Optional local section heading, paragraphs, and closing action line. */
  localHeading?: string;
  localDetails?: string[];
  localAction?: string;
  /** Optional city-specific FAQs appended to the base location FAQs. */
  extraFaqs?: FaqItem[];
  /** Slugs of related locations for internal linking. */
  nearby: string[];
  /** Hero photo (public/images) with alt text and a CSS object-position focal point. */
  image: string;
  imageAlt: string;
  imageFocus: string;
  /** Flip to true only once contractor coverage is confirmed. */
  coverageConfirmed: boolean;
  /** NWS forecast point (and, for a state, the alert area code). Omit to hide the weather panel. */
  weather?: { lat: number; lon: number; label: string; alertArea?: string };
}

const path = (slug: string) => `/hvac-contractor-${slug}`;

// Location pages. Contractor coverage has not been confirmed for any of them.
export const locations: ServiceLocation[] = [
  {
    slug: "texas", name: "Texas", state: "Texas", type: "state", path: path("texas"), weather: { lat: 30.2672, lon: -97.7431, label: "Austin (Central Texas)", alertArea: "TX" }, image: "/images/hero.jpg", imageAlt: "Technician servicing an outdoor air conditioning unit at a home", imageFocus: "object-[50%_45%]", coverageConfirmed: false,
    context: "Texas homes and businesses rely heavily on air conditioning through long, hot summers, while heating still matters during cold snaps. Climate varies a lot from the Gulf Coast to the Panhandle, so the right equipment and service needs differ by region.",
    nearby: ["austin", "dallas", "fort-worth", "houston", "san-antonio", "el-paso"],
  },
  {
    slug: "austin", name: "Austin", state: "Texas", type: "city", path: path("austin"), weather: { lat: 30.2672, lon: -97.7431, label: "Austin" }, image: "/images/form-tech.jpg", imageAlt: "Technician checking an outdoor air conditioning unit with gauges", imageFocus: "object-[45%_50%]", coverageConfirmed: false,
    context: "Central Texas has long, hot cooling seasons, so air conditioners in Austin often run for months at a time. Winters are milder, but furnaces and heat pumps still need to work during cold snaps.",
    nearby: ["san-antonio", "dallas", "houston", "fort-worth", "texas"],
  },
  {
    slug: "dallas", name: "Dallas", state: "Texas", type: "city", path: path("dallas"), weather: { lat: 32.7767, lon: -96.797, label: "Dallas" }, image: "/images/svc-commercial.jpg", imageAlt: "Commercial rooftop air conditioning units against a blue sky", imageFocus: "object-[60%_50%]", coverageConfirmed: false,
    context: "North Texas has hot summers and winters that can swing between mild and freezing, so both cooling and heating equipment see regular use. Systems that work hard in both seasons can wear out in different ways.",
    nearby: ["fort-worth", "irving", "arlington", "plano", "texas"],
  },
  {
    slug: "houston", name: "Houston", state: "Texas", type: "city", path: path("houston"), weather: { lat: 29.7604, lon: -95.3698, label: "Houston" }, image: "/images/svc-emergency-ac.jpg", imageAlt: "Technician repairing a rooftop air conditioning unit", imageFocus: "object-[50%_45%]", coverageConfirmed: false,
    context: "Houston combines heat with high humidity, which puts extra demand on air conditioners and can make moisture-related problems, such as clogged condensate drains, more noticeable.",
    nearby: ["katy", "spring", "humble", "austin", "texas"],
  },
  {
    slug: "san-antonio", name: "San Antonio", state: "Texas", type: "city", path: path("san-antonio"), weather: { lat: 29.4241, lon: -98.4936, label: "San Antonio" }, image: "/images/dir-van.jpg", imageAlt: "HVAC service worker smiling beside a white service van", imageFocus: "object-[35%_40%]", coverageConfirmed: false,
    context: "South Central Texas has a long cooling season, so air conditioning is the system most households and businesses depend on. Heating needs are lighter, but equipment should still be ready for cold spells.",
    nearby: ["austin", "houston", "dallas", "fort-worth", "texas"],
  },
  {
    slug: "fort-worth",
    name: "Fort Worth",
    state: "Texas",
    type: "city",
    path: path("fort-worth"),
    weather: { lat: 32.7555, lon: -97.3308, label: "Fort Worth" },
    image: "/images/svc-ac-repair.jpg",
    imageAlt: "HVAC technician inspecting an outdoor air conditioner unit",
    imageFocus: "object-[50%_45%]",
    coverageConfirmed: false,
    metaTitle: "HVAC Contractor Fort Worth, Texas | Repair Help",
    metaDescription: "AC out in Fort Worth heat or a sudden freeze? Check the live forecast, browse Fort Worth listings, and send one request to look for local HVAC help.",
    heroLead:
      "When the house hits 88 degrees after dark and the outdoor unit just hums and quits, it feels like every HVAC company only picks up when the weather is mild. You're probably thinking another website will just hand you ten dead numbers while your family sweats through another sleepless night. Here's the good news: you can check the live Fort Worth forecast, browse local businesses listed here, and send one repair request—without playing endless phone tag.",
    context:
      "Tarrant County stretches from triple-digit summer afternoons to sharp winter freezes, so both cooling coils and heating systems get pushed to their limits across Fort Worth.",
    localHeading: "What shapes HVAC repairs in Fort Worth homes",
    localDetails: [
      "From older pier-and-beam bungalows and brick ranches in Fairmount and Arlington Heights to two-story attics out toward Alliance and Benbrook, Fort Worth homes lose cool air fast when ductwork leaks or an aging capacitor gives out in July.",
      "Before you agree to a major replacement, check the National Weather Service temperature swings below so you know if a hard freeze or heat advisory is rolling in, and verify any contractor's Texas TDLR license (TACLA or TACLB) and City of Fort Worth mechanical permit requirements directly.",
    ],
    localAction: "One clear request. Real local listings. Take two minutes to describe what you hear or feel, and picture cool, dry air moving through your home again.",
    extraFaqs: [
      {
        question: "Do HVAC replacements in Fort Worth need a city permit and TDLR license?",
        answer: "In Texas, HVAC contractors must hold an active Texas Department of Licensing and Regulation (TDLR) license. Full system replacements in Fort Worth typically require a City of Fort Worth mechanical permit; confirm both directly with the contractor before work begins.",
      },
    ],
    nearby: ["dallas", "arlington", "plano", "texas"],
  },
  {
    slug: "katy",
    name: "Katy",
    state: "Texas",
    type: "city",
    path: path("katy"),
    weather: { lat: 29.7858, lon: -95.8245, label: "Katy" },
    image: "/images/svc-breakdown.jpg",
    imageAlt: "Technician diagnosing a residential air conditioning compressor",
    imageFocus: "object-[50%_45%]",
    coverageConfirmed: false,
    metaTitle: "HVAC Contractor Katy, Texas | Repair Help",
    metaDescription: "Sticky heat and a silent AC in Katy? Check the live forecast, scan local Katy HVAC listings, and send one request to look for repair help nearby.",
    heroLead:
      "When Gulf Coast humidity turns your living room thick and clammy—and the attic unit shuts off with a wet drain pan—it feels like everyone in West Houston is booked out for days. You're probably tired of leaving voicemails that never get returned while the kids can't sleep. Here's the good news: check the live Katy weather below, browse Katy HVAC listings, and send one request so you can move toward relief fast.",
    context:
      "Katy sits across Harris, Fort Bend, and Waller counties in heavy Gulf Coast humidity, where air conditioners pull double duty cooling hot attics and removing indoor moisture.",
    localHeading: "Common AC and humidity issues around Katy",
    localDetails: [
      "Across Cinco Ranch, Old Katy, and Fulshear-border neighborhoods, summer moisture pushes attic condensate lines hard. Algae buildup trips float switches overnight, and oversized single-stage units often cool the thermostat fast without drying out the damp air inside.",
      "Check the 7-day Katy forecast below to spot heat advisories early, browse the Katy businesses listed on this page, and verify any contractor's Texas TDLR license and local county or City of Katy permit steps before approving major equipment work.",
    ],
    localAction: "No guessing. No calling down ten dead numbers. Describe what you see, smell, or hear in the form below and send your request when you're ready.",
    extraFaqs: [
      {
        question: "Why does my Katy AC shut off even when the thermostat is set to cool?",
        answer: "High humidity around Katy creates heavy condensation. A clogged condensate drain line often trips the safety float switch in the attic drain pan to prevent ceiling water damage. Mention any water near the indoor unit or shutoff pan when requesting help.",
      },
    ],
    nearby: ["houston", "spring", "humble", "texas"],
  },
  {
    slug: "spring",
    name: "Spring",
    state: "Texas",
    type: "city",
    path: path("spring"),
    weather: { lat: 30.0799, lon: -95.4172, label: "Spring" },
    image: "/images/svc-heating.jpg",
    imageAlt: "Technician servicing an outdoor HVAC system in residential yard",
    imageFocus: "object-[50%_45%]",
    coverageConfirmed: false,
    metaTitle: "HVAC Contractor Spring, Texas | Repair Help",
    metaDescription: "Cooling trouble in Spring, TX? Check the live forecast, browse local Spring HVAC listings, and send one request to look for independent repair help.",
    heroLead:
      "When warm air blows from the vents on a muggy Spring afternoon—or a January cold front leaves a burnt-dust smell and a cold house—you don't want to gamble on who actually picks up the phone. You're probably wondering if a directory can do more than dump a wall of ads in your lap. Here's the good news: check the live Spring forecast, scan local HVAC businesses below, and send one straightforward request.",
    context:
      "Spring combines North Houston heat and heavy humidity with dense pine and oak tree cover, which affects outdoor coil airflow and strains aging systems.",
    localHeading: "What homeowners in Spring run into most",
    localDetails: [
      "From Old Town Spring and Cypresswood to Gleannloch Farms and Imperial Oaks, pine needles, oak pollen, and storm debris pack into outdoor condenser fins and choke airflow. Many 1990s and 2000s homes also run older ductwork and aging systems where coil leaks or failing blower motors show up during peak summer heat.",
      "Review the live National Weather Service forecast for Spring below, look through local businesses listed in the directory, and always verify a contractor's Texas TDLR license directly before scheduling a repair or replacement.",
    ],
    localAction: "One place to check the weather, scan local businesses, and start your repair request. Tell us what's happening at your home when you're ready.",
    extraFaqs: [
      {
        question: "What should I check before calling an HVAC pro in Spring, TX?",
        answer: "Make sure your thermostat has power, check if the breaker tripped, look for a clogged air filter, and check whether pine needles or leaves are blocking the outdoor condenser unit. Never force a unit back on if you smell gas or burning wires.",
      },
    ],
    nearby: ["houston", "katy", "humble", "texas"],
  },
  {
    slug: "plano",
    name: "Plano",
    state: "Texas",
    type: "city",
    path: path("plano"),
    weather: { lat: 33.0198, lon: -96.6989, label: "Plano" },
    image: "/images/svc-furnace.jpg",
    imageAlt: "Technician checking residential heating and cooling equipment",
    imageFocus: "object-[50%_45%]",
    coverageConfirmed: false,
    metaTitle: "HVAC Contractor Plano, Texas | Repair Help",
    metaDescription: "Upstairs baking in Plano or furnace blowing cold? Check the live forecast, browse Plano HVAC listings, and send one request to look for help now.",
    heroLead:
      "When upstairs bedrooms bake at 85 degrees while the downstairs thermostat lies—or a Collin County cold snap leaves your furnace clicking without heat—calling down a long list of voicemails is the last thing you need. You're probably skeptical that anyone will actually follow through quickly. Here's the good news: check the live Plano forecast, review local listings below, and send one request to get moving.",
    context:
      "Plano sees scorching North Texas summers and sudden winter freezes, putting heavy seasonal demand on both attic ductwork and gas or heat-pump heating.",
    localHeading: "East vs. West Plano HVAC challenges",
    localDetails: [
      "In 1970s and 1980s East Plano ranch homes, aging attic ducts and leaky return plenums often rob bedrooms of airflow. Out in West Plano two-story homes, damper motors, zone boards, and overloaded attic units are frequent culprits when one floor won't cool.",
      "Check the 7-day Collin County forecast below before a freeze or heat wave hits, compare local Plano businesses listed here, and confirm TDLR licensing and City of Plano mechanical permits directly with any contractor you choose.",
    ],
    localAction: "Check the forecast, look over the local businesses below, and send your request when you're ready so you can get your home comfortable again.",
    extraFaqs: [
      {
        question: "Why is my upstairs so much hotter than downstairs in Plano?",
        answer: "Two-story North Texas homes often struggle with solar heat gain in the attic, leaky return ducts, or a stuck zone damper. A technician can measure static pressure, airflow, and damper operation rather than guessing at a bigger unit.",
      },
    ],
    nearby: ["dallas", "fort-worth", "houston", "texas"],
  },
  {
    slug: "arlington",
    name: "Arlington",
    state: "Texas",
    type: "city",
    path: path("arlington"),
    weather: { lat: 32.7357, lon: -97.1081, label: "Arlington" },
    image: "/images/svc-emergency-ac.jpg",
    imageAlt: "Technician repairing a rooftop air conditioning unit",
    imageFocus: "object-[50%_45%]",
    coverageConfirmed: false,
    metaTitle: "HVAC Contractor Arlington, Texas | Repair Help",
    metaDescription: "AC blowing warm in Arlington heat or furnace out? Check the live forecast, browse Arlington listings, and send one request to look for local HVAC help.",
    heroLead:
      "When your AC quits at 4 PM along I-30 and the bedroom temperature climbs past 86, it feels like everyone in the Mid-Cities is booked out till next week. You're probably thinking another website will just hand you ten dead voicemails while your family sweats through a long night. Here's the good news: you can check the live Arlington forecast below, browse local HVAC businesses listed here, and send one repair request—without calling down half the Metroplex.",
    context:
      "Sitting between Dallas and Fort Worth, Arlington swings from triple-digit Tarrant County summers to sharp winter cold snaps, pushing both cooling compressors and heating systems to their limits.",
    localHeading: "What breaks first in Arlington HVAC systems",
    localDetails: [
      "Across North Arlington ranch homes, Pantego-area older builds, and two-story brick houses south of I-20, heavy clay soil movement and long August run times put extra strain on attic ductwork, blower motors, and outdoor start capacitors.",
      "Check the 7-day Arlington forecast below to spot heat advisories or freeze warnings early, verify any contractor's Texas TDLR license (Class A or B TACL) directly, and confirm City of Arlington mechanical permits before approving a full system replacement.",
    ],
    localAction: "One simple step. No phone tag. Tell us what you hear or feel in your home and send your request when you're ready so you can get your living room comfortable again.",
    extraFaqs: [
      {
        question: "Do HVAC replacements in Arlington require a city permit?",
        answer: "Full HVAC replacements and major mechanical changes in Arlington typically require a City of Arlington mechanical permit pulled by a TDLR-licensed contractor, followed by a city inspection. Verify both permit handling and TDLR license status directly before work begins.",
      },
    ],
    nearby: ["fort-worth", "irving", "dallas", "texas"],
  },
  {
    slug: "humble",
    name: "Humble",
    state: "Texas",
    type: "city",
    path: path("humble"),
    weather: { lat: 29.9988, lon: -95.2622, label: "Humble" },
    image: "/images/form-tech.jpg",
    imageAlt: "Technician checking an outdoor air conditioning unit with gauges",
    imageFocus: "object-[45%_50%]",
    coverageConfirmed: false,
    metaTitle: "HVAC Contractor Humble, Texas | Repair Help",
    metaDescription: "Clammy indoor heat around Humble or Lake Houston? Check the live forecast, scan Humble HVAC listings, and send one request to look for repair help.",
    heroLead:
      "When Lake Houston humidity creeps indoors and the air handler keeps dripping or shutting off, it feels like your house turns into a greenhouse before sunset. You're probably wondering if any online directory actually helps you avoid endless hold music and unanswered voicemails. Here's the good news: check the live Humble weather below, browse local Humble HVAC listings, and send one request toward real relief.",
    context:
      "Humble sits just northeast of Houston near Lake Houston, where heavy Gulf Coast humidity forces air conditioners to pull moisture out of thick air for months at a time.",
    localHeading: "Humidity, condensate drains, and Humble permits",
    localDetails: [
      "Around Atascocita, Kingwood-border neighborhoods, and older Humble streets off US-59, algae buildup clogs attic drain lines and oversized single-stage units often cool the thermostat fast without drying damp rooms—leaving musty smells behind.",
      "Review the live Humble forecast below, check whether your address sits inside City of Humble limits, the Houston ETJ, or unincorporated Harris County for permit rules, and always verify your contractor's Texas TDLR license directly before major work starts.",
    ],
    localAction: "No runaround. No guessing in the dark. Describe what you smell, hear, or see near the unit and send your request when you're ready.",
    extraFaqs: [
      {
        question: "Why does my Humble AC cool the air but leave the house feeling clammy?",
        answer: "High humidity near Lake Houston requires steady run times to remove moisture. Short-cycling (often from an oversized unit, dirty coils, or fan speed settings) cools the thermostat before dehumidifying the room. Ask a TDLR-licensed technician to check airflow, static pressure, and drain lines.",
      },
    ],
    nearby: ["houston", "spring", "katy", "texas"],
  },
  {
    slug: "irving",
    name: "Irving",
    state: "Texas",
    type: "city",
    path: path("irving"),
    weather: { lat: 32.814, lon: -96.9489, label: "Irving" },
    image: "/images/svc-ac-repair.jpg",
    imageAlt: "HVAC technician inspecting an outdoor air conditioner unit",
    imageFocus: "object-[50%_45%]",
    coverageConfirmed: false,
    metaTitle: "HVAC Contractor Irving, Texas | Repair Help",
    metaDescription: "AC struggling in Irving or furnace blowing cold? Check the live forecast, browse Irving HVAC listings, and send one request to look for local repair help.",
    heroLead:
      "When the thermostat climbs past 84 at midnight and a buzzing outdoor condenser refuses to kick on, it feels like you're stuck gambling on whoever happens to answer first. You're probably thinking another form will just waste your morning while the house stays uncomfortable. Here's the good news: check the live Irving forecast below, browse local Irving listings, and send one request so you can move forward fast.",
    context:
      "In central Dallas County, Irving mixes long stretches of blistering summer sun with sharp winter fronts, putting heavy wear on both outdoor condensers and gas or heat-pump heating.",
    localHeading: "What shapes HVAC repairs across Irving",
    localDetails: [
      "From mid-century brick homes in South Irving to newer two-story builds and townhomes in Las Colinas and Valley Ranch, aging attic return ducts, dusty builder-grade coils, and tripped high-limit furnace switches during January cold snaps are common trouble spots.",
      "Check the 7-day Irving forecast below before extreme heat or freezing temperatures arrive, verify any contractor's Texas TDLR license directly, and confirm City of Irving Inspections Department mechanical permits and final inspections for full replacements.",
    ],
    localAction: "One clear request. Real local listings. Share what your system is doing and picture quiet, even temperatures across every room again.",
    extraFaqs: [
      {
        question: "Who pulls an HVAC mechanical permit in Irving, Texas?",
        answer: "In the City of Irving, mechanical permits for HVAC replacements and major alterations are normally pulled by a TDLR-licensed contractor through the city's Inspections Department, followed by required municipal inspections. Confirm permit responsibility in writing before work begins.",
      },
    ],
    nearby: ["dallas", "arlington", "fort-worth", "plano", "texas"],
  },
  {
    slug: "el-paso",
    name: "El Paso",
    state: "Texas",
    type: "city",
    path: path("el-paso"),
    weather: { lat: 31.7587, lon: -106.4869, label: "El Paso" },
    image: "/images/hero.jpg",
    imageAlt: "Technician servicing an outdoor air conditioning unit at a home",
    imageFocus: "object-[50%_45%]",
    coverageConfirmed: false,
    metaTitle: "HVAC Contractor El Paso, Texas | Repair Help",
    metaDescription: "Swamp cooler failing or refrigerated air out in El Paso? Check the live forecast, scan El Paso listings, and send one request to look for HVAC help.",
    heroLead:
      "When dry West Texas heat turns bedrooms stifling—or your evaporative cooler stops dropping the temperature right as monsoon humidity rolls across the Franklin Mountains—waiting on callbacks feels exhausting. You're probably thinking an online directory won't even understand El Paso swamp coolers vs. refrigerated air. Here's the good news: check the live El Paso forecast below, browse El Paso listings, and send one request.",
    context:
      "El Paso's Chihuahuan Desert climate combines intense dry summer heat, spring dust storms, brief monsoon humidity, and chilly desert winter nights—testing both evaporative coolers and refrigerated air systems.",
    localHeading: "Evaporative coolers, refrigerated air, and El Paso permits",
    localDetails: [
      "Across Westside, Eastside, Northeast, and Lower Valley homes, rooftop evaporative (swamp) coolers struggle when late-summer humidity spikes or pads crust up with desert minerals. Many households convert to refrigerated air or maintain dual-season heat pumps—which changes electrical load and ductwork requirements.",
      "Check the 7-day El Paso forecast below for heat advisories or freeze warnings, verify any contractor's Texas TDLR license directly (and EPA Section 608 certification for refrigerant work), and confirm City of El Paso mechanical and electrical permits before a conversion or unit swap.",
    ],
    localAction: "Tell us whether you run an evaporative cooler, refrigerated air, or gas furnace. Take two minutes below and send your request when you're ready.",
    extraFaqs: [
      {
        question: "Do evaporative-to-refrigerated air conversions in El Paso need permits?",
        answer: "Yes. Converting from an evaporative cooler to refrigerated air typically requires City of El Paso mechanical and electrical permits, inspections, and a TDLR-licensed contractor with EPA Section 608 certification for refrigerant handling. Confirm permits and licensing directly before signing.",
      },
    ],
    nearby: ["san-antonio", "austin", "texas"],
  },
];

/** Location pages are live. */
export const locationPagesPublished = true;

export const getLocation = (slug: string | undefined) => locations.find((l) => l.slug === slug);

/** "Austin, Texas" for cities; "Texas" for states. */
export const locationLabel = (l: ServiceLocation) => (l.type === "city" ? `${l.name}, ${l.state}` : l.name);
