# Car-less and far from a supermarket

*Where distance to food and the lack of a vehicle overlap: a county-level design study for USDA food access stakeholders*

**Student:** Taher Turki  
**Course:** CIS 671: Information Visualization  
**Assignment:** Module Three, Design Study Lite  
**Date:** December 2026  
**Live tool:** <https://turki-ta.github.io/cis671-module03-food-access/>

## Summary for stakeholders

- 2,080,499 U.S. households (1.78%) have no vehicle and live more than 1 mile from a supermarket.
- Ranking counties by rate and ranking them by number of households gives nearly opposite lists. Of the top 100 counties on each list, 1 is shared. The rate list covers 3.23% of affected households; the count list covers 25.71%.
- Distance by itself is a weak screen (rank correlation of 0.61 with the vehicle-based rate), and several of the highest rates, in remote Alaska and in Amish settlement counties, need a different reading than the number suggests.

## 1. Learning

I had no background in food policy, so I read before plotting anything: the CORGIS Food Access page (Whitcomb et al., 2021), whose file is a county roll-up of the USDA Economic Research Service (ERS) Food Access Research Atlas, then the Atlas documentation (USDA ERS, 2026) and the ERS report behind the original distance estimates (Ver Ploeg et al., 2012).

Three things from that reading shaped the project:

- "Low access" means living far from a supermarket, supercenter, or large grocery store. "Far" is measured four ways: more than ½ mile or 1 mile (intended for urban areas) and more than 10 or 20 miles (intended for rural areas).
- Distance alone says little about hardship. A household 3 miles from a store with two cars is in a different position than one with none, so ERS also counts households that have no vehicle and live beyond a given distance.
- The measure has known blind spots. Distance is straight-line, smaller stores (dollar stores included) are left out, and online ordering, food pantries, and food banks are not counted (USDA ERS, 2026).

The stakeholders I have in mind are USDA program analysts and state SNAP staff who decide where access programs go. Their practical question is where distance actually hurts, which pointed me to the vehicle measure over the headline "people far from a store" counts.

For method I followed the design study stages of Sedlmair et al. (2012) in reduced form and used Munzner's (2014) what-why-how framing to keep data, tasks, and visual design apart. I played both designer and user, the main shortcut of a "lite" study.

## 2. Winnowing

I kept all 3,142 counties (50 states plus DC) and 12 of the 25 columns: county, state, population, housing units, the four "people beyond the threshold" counts, and the four "households with no vehicle beyond the threshold" counts.

Each kept column does a job in Step 3. County and state identify and group the items. The no-vehicle count is the outcome, and housing units turn it into a rate; without that, a county of 82 residents and one of 9,818,605 cannot be compared. The "people beyond" counts over population give the plain distance measure I test the outcome against. The set is also sufficient: the dropped columns (children, seniors, low-income people, group quarters) count people, not households, so they cannot be crossed with the vehicle measure at county level.

The CORGIS page does not say which Atlas release it packages, so I summed the ERS 2019 tract file (72,531 tracts) by county and compared. The 3,141 counties that match by name are identical on every column I kept (the one that fails, Doña Ana County, New Mexico, has a broken character in its name). The data are therefore the 2019 release: a 2019 store directory, 2010 Census population and housing units, and 2014-18 American Community Survey vehicle data (USDA ERS, 2021).

Biases and limitations I carried forward:

- The newest input is from 2019 and the population base is 2010.
- Straight-line distance ignores roads, rivers, and transit.
- Only supermarkets, supercenters, and large grocery stores count.
- Counties hide tract-level variation, and in the 120 counties with fewer than 1,000 households the rate swings on a few households.
- There are no FIPS codes, coordinates, or urban/rural flags.
- "No vehicle" cannot separate constraint from choice (see Step 8).

### Data abstraction

The dataset is a flat table: items are counties and attributes are columns. Counties nest inside states, and there is no usable geometry.

I considered treating the rate as diverging around the national value, but nothing changes in kind at that point, so it stays sequential with the national value as a reference.

| Attribute | Type | Ordering | Notes |
|:--|:--|:--|:--|
| County name | Categorical (key) | None | 3,142 items |
| State; Census region (derived) | Categorical | None | 51 and 4 groups |
| Distance threshold | Ordinal | Sequential: ½ < 1 < 10 < 20 miles | Selects the count columns |
| Population; housing units | Quantitative (count) | Sequential | Denominators; right-skewed |
| People beyond threshold (4 columns) | Quantitative (count) | Sequential | Distance only |
| No-vehicle households beyond threshold (4 columns) | Quantitative (count) | Sequential | Outcome; 713 zeros at 10 miles |
| Rate: no-vehicle households beyond threshold / housing units (derived) | Quantitative (ratio, 0 to 100%) | Sequential | Skewness 7.44 at 1 mile |
| Share of residents beyond threshold (derived) | Quantitative (ratio, 0 to 100%) | Sequential | Median 65.88% at 1 mile |
| Rank by rate; rank by count (derived) | Ordinal | Sequential | Used from Step 7 on |

## 3. Discover

I wrote the stakeholder questions in plain domain language first:

1. Where is the share of car-less, far-from-store households highest, and is a high state figure spread across its counties or driven by a few?
2. If an agency looked only at distance, would it find the same counties?

I then rewrote each with the 5W+H questions of Schulz et al. (2013) and Munzner's (2014) action and target vocabulary, checking that no wording assumed a visual form. The three ways of relating things follow Gleicher et al. (2011).

| | T1: Find and compare high-rate places | T2: Test distance as a stand-in |
|:--|:--|:--|
| **Why** | Explore: discover how the rate is distributed and locate the extremes. Then present the ranking. | Confirm: test the hypothesis that counties where most residents live far from a store also have the highest rate. Then present the answer. |
| **How** | Navigate from all states to one state, then to single counties. Organize by ordering states on their rate and grouping counties under their state. Relate each county to its state and the nation: groups side by side (juxtaposition), reference values laid over the county values (superposition). | Relate the two measures by placing both on the same items in one shared space (superposition). Compute the strength of the association and state it directly (explicit encoding). Navigate to the exceptions in both directions and organize them by rate. |
| **What** | Rate per county (quantitative), state (categorical), state and national rates (derived), extremes and spread within each state. | Share of residents beyond the threshold and rate (both quantitative), their rank correlation (derived), outliers. |
| **Where** | All 3,142 counties, then one state's counties, then single counties. | All counties at once for the trend; small subsets for the exceptions. |
| **When** | First. It produces the candidate places for T2. | Second, once the high-rate places are known. |
| **Who** | A USDA or state analyst who knows the programs but has no visualization training (here, me in that role). | Same analyst; a program manager is the audience. |

## 4. Design V1

The sketch has two side-by-side views of the same counties.

<figure>
<img src="figures/lofi_v1.png" alt="Pen sketch of the first design on dot-grid paper: state rows on the left, county view and table on the right, with handwritten notes.">
<figcaption><strong>Figure 1.</strong> Low-fidelity sketch for V1, drawn before any data were plotted. All marks are placeholders.</figcaption>
</figure>

View A (for T1) gives every state a row. Each county is a small mark on a common horizontal rate scale, and a dark tick marks the state's own rate. Rows are sorted by that tick. Ranking, spread, and outliers are all read from position on one scale, the most accurate channel for quantitative values (Mackinlay, 1986; Munzner, 2014). State is categorical and is carried by spatial region (the row), which leaves color free.

View B (for T2) places each county by two quantitative attributes: share of residents beyond the threshold (horizontal) and the rate (vertical). If distance were a good stand-in, the marks would sit on a tight diagonal.

The views are linked. Selecting a row in A darkens that state's counties in both views; dragging a box in B lights up the boxed counties in A and lists them in a table. Hue has one job: the selected set against gray context.

| Alternative I considered | Why I did not use it |
|:--|:--|
| County choropleth map | The file has no FIPS codes or coordinates. Even with them, a map sizes counties by land area, so large, sparsely populated counties dominate, and color lightness is a weaker channel for magnitude than position. |
| One bar per state | Shows the ranking but hides the spread inside a state, which T1 asks about. |
| Box plot per state | Summarizes spread but hides the individual counties, which are what a program would fund. States also run from 1 county (DC) to 254 (Texas). |

The cost of this design is geography: neighbors and regional clusters are not visible. Fitting 51 rows on one screen also means thin rows, so I expected overplotting from the start (see the note about outliers in Figure 1).

## 5. Implement V1

`scripts/prep_data.py` (pandas) cleans the CSV, computes the rates, and writes a small JSON file for the tool plus `scripts/summary_stats.json`, the source of every number in this report. The tool is a static page built with D3 v7 (Bostock et al., 2011) stored locally, with no build step and no external requests, so it runs on GitHub Pages at the URL above. A header switch moves between Iteration 1 (V1) and Iteration 2 (V2).

| Element in V1 | What it serves |
|:--|:--|
| State rows sorted by rate, county marks on one scale | T1: organize, then compare within and across states |
| State tick and U.S. rate line over the county marks | T1: relate, by superposition |
| Views A and B side by side with a shared selection | Moving from T1 to T2, by juxtaposition |
| Rank correlation printed in View B's subtitle | T2: explicit encoding |
| Search, sort, hover details, state focus, brush | Exploration |
| Sentence titles, legends, source footer, Presentation toggle | Communication |

For communication, each view's title is a sentence computed from the current data and selection (compare Figures 2 to 4). The Presentation toggle hides the controls and enlarges the titles for a slide (Figure 5), and view state is stored in the URL so a view can be sent as a link.

<figure>
<img src="figures/v1_overview.png" alt="V1 overview: state rows on the left, county scatterplot and table on the right.">
<figcaption><strong>Figure 2.</strong> V1 at the 1-mile threshold. View A (left): one row per state on a square-root rate scale. View B (right): counties by share of residents beyond 1 mile and by rate.</figcaption>
</figure>

Several things changed once real data were on screen:

1. Skew. On a linear scale, 95% of counties sat in the first 13.04% of the axis, because a few Alaska areas reach 54.56% while the median county is at 2.55%. A log scale was out because 19 counties are exactly zero. A square-root scale keeps zero and spreads the crowded low end, at the cost of uneven tick spacing, so the scale is named in the subtitle and axis title.
2. Overplotting. Marks are semi-transparent, and in View A they are jittered within the row.
3. The state tick vanished under highlighted county marks, so it is now drawn on top with a white edge.
4. County labels collided. A placement routine now tries positions beside the mark and otherwise lifts the label onto a leader line.
5. A brushed set used to disappear when the Presentation toggle redrew the page, and counties sitting exactly at 100% could not be boxed until the brush reached past the plot edge.
6. Color. The selected set uses Okabe and Ito's (2008) vermillion on neutral gray, checked with a color-vision-deficiency simulation.

A Playwright script loads the page headless, fails on any console error or external request, and asserts that acting on one view changes the other (selecting West Virginia must highlight exactly 55 counties in View B).

<figure>
<img src="figures/v1_state_focus.png" alt="V1 with West Virginia selected; its counties are dark in both views.">
<figcaption><strong>Figure 3.</strong> V1 with West Virginia selected in View A. Its counties are darkened in both views and listed under View B.</figcaption>
</figure>

<figure>
<img src="figures/v1_brush.png" alt="V1 with a brushed box around the highest-rate counties in the scatterplot.">
<figcaption><strong>Figure 4.</strong> V1 with the ten highest-rate counties brushed in View B. The same counties light up in View A, and the title reports their combined total.</figcaption>
</figure>

<figure>
<img src="figures/v1_presentation.png" alt="V1 in presentation view without the controls row.">
<figcaption><strong>Figure 5.</strong> V1 in presentation view: controls hidden, titles enlarged, legends and source line kept.</figcaption>
</figure>

## 6. Deploy V1

With the user hat on, I ran both tasks at the 1-mile threshold, the only one V1 offers.

### T1: where is the rate highest?

Nationally, 2,080,499 of 116,716,292 households (1.78%) have no vehicle and live more than 1 mile from a supermarket. View A puts Alaska first (4.98%), then West Virginia (4.42%), Mississippi (3.81%), Kentucky (3.39%), and South Carolina (3.37%). Of the 10 highest-rate states, 8 are in the South. California is lowest (0.63%).

The rows also show how much a state figure hides. West Virginia's 55 counties (Figure 3) run from 1.93% to 12.77% (McDowell County), and Alaska's from 0.69% to 54.56%. Only 50 counties in the country exceed 10%.

Brushing the top of View B (Figure 4) isolates the ten highest-rate counties: 8 in Alaska, led by Kusilvak Census Area at 54.56%, plus Holmes County, Ohio (26.04%) and LaGrange County, Indiana (24.04%), which I did not expect and return to in Step 8.

### T2: does distance find the same counties?

Distance alone is a loose guide. The rank correlation between the share of residents beyond 1 mile and the rate is 0.61. In View B the cloud fans out to the right: among the 251 counties where at least 90% of residents live beyond 1 mile, the rate runs from 0% to 46.84% (median 4.16%). Of those, 38 are below the national rate, mostly in Nebraska (8), Texas (7), and North Dakota (5): nearly everyone there lives far from a store, and nearly everyone has a vehicle. The reverse also occurs: 20 counties are below the median for distance yet in the top 5% for the rate, such as Petersburg city, Virginia (12.59%, with 52.56% of residents beyond 1 mile).

A distance-only screen would therefore pick up remote but motorized counties and miss closer-in places where many households have no car.

### What V1 could not answer

The table under Figure 4 gave it away. The ten highest-rate counties hold 13,207 affected households, 0.63% of the national total. Maricopa County, Arizona holds 13,735 by itself and ranks 2,813th by rate (0.97%). V1 encodes the rate in every view and the count only in tables and hover details, so a manager using it would leave with a list of places holding almost none of those households.

## 7. Iterate

### New task

The question Step 6 left open: if a program can reach only a fixed number of counties, should it pick the highest rates or the most households, and how much does the choice matter?

| | T3: Compare two rules for choosing target counties |
|:--|:--|
| **Why** | Explore, then confirm: a manager with funding for a fixed number of counties needs to know what each rule gives up. Then present. |
| **How** | Organize by ranking the same items two ways. Relate the two resulting sets (overlap, totals, size of the places). Navigate by changing how many counties are taken. As a sensitivity check, repeat at each distance threshold. |
| **What** | Affected households per county (quantitative); rank under each ordering (ordinal, derived); cumulative share of the national total reached by the first *n* counties (derived); membership in each resulting set (categorical, derived). |
| **Where** | The first *n* counties under each ordering, with *n* chosen by the user; then the states they belong to. |
| **When** | After T1 and T2, reusing their results. |
| **Who** | The same analyst, now preparing a recommendation for a program manager. |

V1 failed this task in three ways: counts had no visual encoding, a set could be defined only by a hand-drawn box and not by a rule, and the threshold was fixed at 1 mile.

### V2 design

I went back to Step 4 with a new sketch (Figure 6). Views A and B stay, since T1 and T2 still matter, and a third view is added.

- View A gains an aligned bar per state for the number of affected households. Putting counts and rates on one shared scale would mix two units in one frame, so the bars get their own column.
- In View B, circle area encodes a county's affected households. Area is a weaker channel than position, but both positions are taken and the job is only "large versus small."
- View C (new) plots the cumulative share of affected households covered against the number of counties targeted, one line per ordering on a shared scale, with a draggable list length *n*. The two lists get two hues (blue for count, vermillion for rate) that also mark those counties in A and B. A set brushed in B appears in C as a single marker, so a custom list can be compared with both rules.
- A threshold switch redraws all three views.

<figure>
<img src="figures/lofi_v2.png" alt="Pen sketch of the second design with three columns: state rows with count bars, county view with sized circles, and a coverage view with two curves. The new parts are drawn in red.">
<figcaption><strong>Figure 6.</strong> Low-fidelity sketch for V2. Red pen and numbered notes mark what is new relative to Figure 1.</figcaption>
</figure>

The trade-offs: three columns leave View B narrower, and the V1 selection table gave way to two short top-5 lists. Sized circles occlude each other, so larger ones are drawn first and semi-transparent. Small multiples for the four thresholds would make cross-threshold comparison direct, but twelve views do not fit one screen; with a switch, that comparison relies on memory. View C stops at 500 counties, because a curve over all 3,142 would squeeze the first hundred into a sliver.

### V2 implementation

V2 shares V1's code, including the presentation view (Figure 10), and V1 stays available through the header switch. Two fixes came from testing: labels over large circles were unreadable until they moved onto leader lines, and my hand-written title claiming the two lists "barely meet" turned out to be false at 10 miles, so titles now state the computed overlap.

<figure>
<img src="figures/v2_overview.png" alt="V2 overview with three linked views and two colored target lists.">
<figcaption><strong>Figure 7.</strong> V2 at 1 mile with lists of 100 counties. Blue: counties with the most affected households. Vermillion: counties with the highest rate.</figcaption>
</figure>

<figure>
<img src="figures/v2_list_300.png" alt="V2 with the list length dragged to 300 counties.">
<figcaption><strong>Figure 8.</strong> V2 after dragging the list length to 300 in View C. Both lists grow in Views A and B, and the titles update.</figcaption>
</figure>

<figure>
<img src="figures/v2_threshold_10mi.png" alt="V2 at the 10-mile threshold.">
<figcaption><strong>Figure 9.</strong> V2 at the 10-mile threshold. The two lists overlap far more, and the scales adjust to the much smaller totals.</figcaption>
</figure>

<figure>
<img src="figures/v2_presentation.png" alt="V2 in presentation view with Mississippi selected.">
<figcaption><strong>Figure 10.</strong> V2 in presentation view with Mississippi selected.</figcaption>
</figure>

### V2 deployment

At 1 mile with lists of 100 (Figure 7), the 100 highest-count counties hold 534,844 affected households, 25.71% of the national total. The 100 highest-rate counties hold 67,272, or 3.23%, and only 1 county is on both lists (Holmes County, Ohio). The lists point to different kinds of places: the median county on the count list has 261,693 households, and on the rate list 4,284. Extending both lists to 300 (Figure 8) gives 46.77% against 8.93%. Half of all affected households live in 346 counties; ranked by rate, it takes 1,648 counties to reach half.

View A tells the same story by state. Texas has the most affected households (135,150) at a below-average rate of 1.51%. Alaska, first by rate, has 12,859, or 0.62% of the national total.

The threshold switch changes the picture (Figure 9). At 10 miles the problem shrinks to 97,425 households (0.08%) and the two rules start to agree: 32 of 100 counties are on both lists, and the rank correlation between distance and the rate rises to 0.89. The largest counts are in Bethel Census Area, Alaska (1,826), Apache County, Arizona (1,657), Navajo County, Arizona (1,498), and McKinley County, New Mexico (1,408). At 20 miles, Alaska alone holds 33.94% of the 16,213 households. At ½ mile the pattern runs the other way: 4,722,832 households (4.05%), and 100 counties by count cover 38.07% against 2.89% by rate.

So the answer to T3 depends on the threshold: at the urban thresholds the two rules select almost disjoint places, and at the rural thresholds they converge on Alaska and the Southwest.

## 8. Reflect, Part 1: Domain Expert

The headline number agrees with the published record. My roll-up gives 1.78% at 1 mile, and ERS reported with 2010 data that "only 1.8 percent of all households live more than 1 mile from a supermarket and do not have a vehicle" (Ver Ploeg et al., 2012). The share is small, but it is over two million households, and the tool shows them in at least four different situations:

- Large metro counties (Maricopa, Allegheny, Harris) have low rates and large counts. Stores exist; the gap is the last mile or two without a car.
- In the rural South and Appalachia the rate itself is high. The South holds 46.27% of all affected households at a rate of 2.21%, against 0.98% in the West.
- In remote Alaska a car is not the missing piece, because many communities are off the road system. The ERS documentation for its newer SNAP-retailer measure notes that 97 Alaska stores could not be placed on the road network, in part because road segments are not open year-round (USDA ERS, 2026).
- Holmes County and LaGrange County are in the top ten by rate, and Lancaster County, Pennsylvania is 8th in the country by count (9,337). These are the three largest Amish settlements, communities that travel by horse and buggy (Young Center, 2017). Much of their "no vehicle" count likely reflects choice, which the measure cannot see.

### Recommendations

For federal programs:

1. Report rate and count together. At 1 mile a 100-county list by rate reaches 3.23% of affected households and a list by count reaches 25.71%, so neither is defensible alone. I would fund two tracks: store development in high-rate rural counties, where the Healthy Food Financing Initiative already offers grants, loans, and technical assistance (Reinvestment Fund, n.d.), and delivery or transport support in high-count metro counties.
2. Look at delivery fees. SNAP online purchasing is available in all 50 states and DC, but delivery fees cannot be paid with benefits and delivery areas are set by retailers (USDA, n.d.). For a household without a car that fee is the barrier, so covering it in high-count counties is worth a pilot. Because the Atlas ignores online ordering (Step 1), such progress would not show in the current measure.
3. Rerun this analysis when ERS updates the measure, expected in winter 2026-27 (USDA ERS, 2026), since the stores are from 2019 and the population from 2010 (Step 2). Public roll-ups should also carry county FIPS codes.

For state agencies:

1. Check transit against the county lists. SNAP agencies and transportation departments in the high-rate Southern states can use lists like the one in Figure 3 to see whether transit or ride services reach a supermarket.
2. Screen with the vehicle measure, not distance: 38 of the 251 most remote counties fell below the national rate (Step 6).
3. Read Alaska and the Plain-community counties separately before any ranking is used to allocate money.

## 9. Reflect, Part 2: Designer

What worked:

- Leaving out the map. Position on a common scale let me show 3,142 counties and still read individual values, and linking by state gave back most of the "where."
- View C. It turned a vague worry (high-rate counties are small) into two numbers a manager can repeat.
- Computed titles. Generating the takeaway sentence from the data forced me to check each claim, and exposed one that was wrong.

What was difficult:

- The skew. Every scale had a cost: linear hid most counties, log could not show zeros, and square-root needs explaining to a non-technical reader. I am still not sure a stakeholder reads its uneven ticks correctly at a glance.
- Overplotting in View B is reduced, not solved, and in V2 the largest circles sit on the densest region.
- Label placement took more time than either V1 view.
- Playing both roles. I know the data too well to stumble where a real analyst would. Sedlmair et al. (2012) treat real collaborators as essential, and this study has none.

What I would change:

- Test with two or three actual analysts, especially the square-root scale and View C.
- Join FIPS codes from the ERS tract file and add a small geographic view, probably a tile grid of states, to bring back adjacency without area distortion.
- Show uncertainty for small counties. The 120 counties under 1,000 households get only a hover note today.
- Add a keyboard alternative to the brush and a layout for narrow screens.
- Go back to tracts. County totals blur the neighborhood-scale variation that the ½-mile and 1-mile thresholds were designed for.

## References

Bostock, M., Ogievetsky, V., & Heer, J. (2011). D3: Data-driven documents. *IEEE Transactions on Visualization and Computer Graphics, 17*(12), 2301-2309. https://doi.org/10.1109/TVCG.2011.185

Gleicher, M., Albers, D., Walker, R., Jusufi, I., Hansen, C. D., & Roberts, J. C. (2011). Visual comparison for information visualization. *Information Visualization, 10*(4), 289-309. https://doi.org/10.1177/1473871611416549

Mackinlay, J. (1986). Automating the design of graphical presentations of relational information. *ACM Transactions on Graphics, 5*(2), 110-141. https://doi.org/10.1145/22949.22950

Munzner, T. (2014). *Visualization analysis and design*. CRC Press.

Okabe, M., & Ito, K. (2008). *Color universal design (CUD): How to make figures and presentations that are friendly to colorblind people*. J*FLY. https://jfly.uni-koeln.de/color/

Reinvestment Fund. (n.d.). *About the Healthy Food Financing Initiative*. Retrieved December 6, 2026, from https://www.investinginfood.com/about-hffi/

Schulz, H.-J., Nocke, T., Heitzler, M., & Schumann, H. (2013). A design space of visualization tasks. *IEEE Transactions on Visualization and Computer Graphics, 19*(12), 2366-2375. https://doi.org/10.1109/TVCG.2013.120

Sedlmair, M., Meyer, M., & Munzner, T. (2012). Design study methodology: Reflections from the trenches and the stacks. *IEEE Transactions on Visualization and Computer Graphics, 18*(12), 2431-2440. https://doi.org/10.1109/TVCG.2012.213

U.S. Department of Agriculture. (n.d.). *Stores accepting SNAP online*. Retrieved December 6, 2026, from https://www.fns.usda.gov/snap/online

U.S. Department of Agriculture, Economic Research Service. (2021). *Food Access Research Atlas: Large Retailer Access Map, 2019* [Data set]. https://www.ers.usda.gov/data-products/food-access-research-atlas/download-the-data

U.S. Department of Agriculture, Economic Research Service. (2026). *Food Access Research Atlas: Documentation and Large Retailer Access Map reference guide*. Retrieved December 6, 2026, from https://www.ers.usda.gov/data-products/food-access-research-atlas

Ver Ploeg, M., Breneman, V., Dutko, P., Williams, R., Snyder, S., Dicken, C., & Kaufman, P. (2012). *Access to affordable and nutritious food: Updated estimates of distance to supermarkets using 2010 data* (Economic Research Report No. 143). U.S. Department of Agriculture, Economic Research Service.

Whitcomb, R., Choi, J. M., & Guan, B. (2021). *CORGIS datasets project: Food access* (Version 3.0.0) [Data set]. https://corgis-edu.github.io/corgis/csv/food_access/

Young Center for Anabaptist and Pietist Studies. (2017). *Twelve largest Amish settlements, 2017*. Elizabethtown College. http://groups.etown.edu/amishstudies/statistics/twelve-largest-settlements-2017/
