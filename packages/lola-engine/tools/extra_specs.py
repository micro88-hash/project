"""Extra subtopics for tools/extra_content.py, on top of vendor/qbulk_specs.py (same line format).

  id | Title | np | flags | keywords | vp | vped

Ids must not repeat a subtopic of the same topic in vendor/qbulk_specs.py.
"""
from vendor.qbulk_specs import parse

EXTRA_SPECS = {
    "daily_life": parse("""
        morning_showers | Morning showers | taking a shower in the morning | daily | shower morning bath | take a shower in the morning | took a shower in the morning
        making_bed | Making the bed | making your bed | chore daily | bed sheets bedroom | make your bed | made your bed
        packed_lunch | Packed lunches | taking a packed lunch | chore daily | lunch box sandwich | take a packed lunch | took a packed lunch
        watering_plants | Watering plants | watering the plants | chore daily | plants water | water the plants | watered the plants
        taking_out_trash | Taking out the trash | taking out the trash | chore | trash rubbish bin | take out the trash | took out the trash
        recycling | Recycling at home | recycling | chore | recycle recycling plastic | recycle | recycled
        paying_bills | Paying bills | paying the bills | chore | bills pay electricity | pay the bills | paid the bills
        tidy_desk | A tidy desk | keeping your desk tidy | chore | desk tidy messy | keep your desk tidy | kept your desk tidy
        evening_walks | Evening walks | going for a walk after dinner | fun daily | walk evening dinner | go for a walk after dinner | went for a walk after dinner
        quick_dinners | Quick dinners | making a quick dinner | chore skill | dinner quick cook | make a quick dinner | made a quick dinner
        tea | Drinking tea | drinking tea | fun daily | tea cup kettle | drink tea | drank tea
        snacks | Snacks | snacks | pl buy | snack chips biscuits | |
        getting_ready | Getting ready | getting ready in the morning | chore daily | ready dress mirror | get ready in the morning | got ready in the morning
        to_do_lists | To-do lists | to-do lists | pl use | list todo task | |
        neighborhood | Your neighborhood | your neighborhood |  | neighborhood street area | |
        kitchens | Kitchens | kitchens | pl | kitchen cook fridge | |
        bedrooms | Bedrooms | bedrooms | pl | bedroom bed room | |
        balconies | Balconies | balconies | pl | balcony flat view | |
        furniture | Furniture | furniture | buy | furniture sofa table | |
        morning_news | Morning news | reading the news in the morning | daily | news morning headlines | read the news in the morning | read the news in the morning
        bus_rides | Taking the bus | taking the bus | chore daily | bus ride stop | take the bus | took the bus
        bike_commute | Cycling to work | riding a bike to work | daily | bike bicycle ride | ride a bike to work | rode a bike to work
        lunch_home | Lunch at home | having lunch at home | daily | lunch home eat | have lunch at home | had lunch at home
        power_cuts | Power cuts | power cuts | pl neg | power electricity cut | |
        broken_appliances | Broken appliances | broken appliances | pl neg | washing machine fridge broken | |
        moving_house | Moving house | moving house | chore | move moving boxes | move house | moved house
        weekday_evenings | Weekday evenings | weekday evenings | pl | evening weekday | |
        chatting_neighbors | Chatting with neighbors | chatting with your neighbors | fun soc daily | neighbor chat | chat with your neighbors | chatted with your neighbors
        fixing_things | Fixing things at home | fixing things at home | chore skill gear | fix repair tools | fix things at home | fixed things at home
        saving_energy | Saving energy | saving energy at home | chore | energy electricity save | save energy at home | saved energy at home
        sunday_mornings | Sunday mornings | Sunday mornings | pl | sunday morning | |
        planning_day | Planning your day | planning your day | chore | plan day schedule | plan your day | planned your day
        night_noise | Noise at night | noise at night | neg | noise night loud | |
        calendars | Calendars | calendars | pl use | calendar date schedule | |
        microwaves | Microwaves | microwaves | pl use buy | microwave food heat | |
        home_offices | Home offices | home offices | pl | desk office home | |
    """),
    "family": parse("""
        family_meals_cooking | Cooking for your family | cooking for your family | chore skill | cook family meal | cook for your family | cooked for your family
        siblings | Brothers and sisters | brothers and sisters | pl | brother sister sibling | |
        cousins | Cousins | cousins | pl | cousin family | |
        grandparents_stories | Grandparents' stories | stories from your grandparents | pl | grandparents story past | |
        family_movie_nights | Family movie nights | watching movies with your family | fun soc daily | movie film family | watch movies with your family | watched movies with your family
        family_rules | Family rules | family rules | pl idea | rule home parents | |
        family_group_chats | Family group chats | family group chats | pl use | chat message family | |
        only_children | Only children | being an only child |  | only child sibling | |
        twins | Twins | twins | pl | twin brother sister | |
        family_jokes | Family jokes | family jokes | pl | joke funny family | |
        family_heirlooms | Family heirlooms | family heirlooms | pl | heirloom old ring | |
        family_resemblance | Family resemblance | looking like your parents |  | look like parent face | |
        family_sundays | Sunday lunches | Sunday lunch with your family | fun soc | sunday lunch family | have Sunday lunch with your family | had Sunday lunch with your family
        family_gardening | Gardening together | gardening with your family | fun soc | garden family plants | garden with your family | gardened with your family
        family_road_trips | Family car journeys | long car journeys with your family | pl | car journey family | |
        new_babies | New babies | new babies in the family | pl | baby newborn family | |
        family_pocket_money | Pocket money as a child | getting pocket money as a child |  | pocket money child | get pocket money | got pocket money
        teenagers | Teenagers | teenagers | pl | teenager teen young | |
        family_holidays_abroad | Family holidays abroad | going abroad with your family | fun soc place | abroad family holiday | go abroad with your family | went abroad with your family
        family_music | Music at home | music in your family |  | music sing family | |
        family_sports | Sports with family | playing sports with your family | fun soc | sport family play | play sports with your family | played sports with your family
        in_laws | In-laws | in-laws | pl | in-law mother father | |
        family_tree | Family trees | your family tree |  | family tree ancestors | |
        family_secrets | Family secrets | family secrets | pl | secret family | |
        family_bedtime | Bedtime stories | bedtime stories | pl | bedtime story child | |
        family_food | Your mother's cooking | home cooking from your childhood |  | home cooking mother food | |
        family_support | Family support | support from your family |  | support help family | |
        family_distance | Living far from family | living far from your family | neg | far away distance family | |
        family_photos_old | Old family albums | old family albums | pl | album photo old | |
        family_celebrations_food | Holiday meals | big holiday meals | pl | holiday meal feast | |
        family_cars | The family car | the family car |  | car family drive | |
        family_garden | Family gardens | family gardens | pl place | garden house yard | |
        family_chores_split | Arguments about chores | arguments about chores | pl neg | chores argue housework | |
        family_vacation_planning | Planning family holidays | planning family holidays | chore | plan holiday family | plan family holidays | planned family holidays
        family_values | Family values | family values | pl idea | values family important | |
    """),
    "friends": parse("""
        friend_dinners | Dinners with friends | having dinner with friends | fun soc | dinner friends restaurant | have dinner with friends | had dinner with friends
        friend_calls | Phone calls with friends | calling your friends | fun soc daily | call phone friend | call your friends | called your friends
        new_neighbors_friends | Friends nearby | friends who live nearby | pl | nearby friend neighbor | |
        friend_holidays | Holidays with friends | going on holiday with friends | fun soc place | holiday friends trip | go on holiday with friends | went on holiday with friends
        friend_gifts | Gifts for friends | buying gifts for friends | fun | gift present friend | buy gifts for friends | bought gifts for friends
        friend_concerts | Concerts with friends | going to concerts with friends | fun soc place | concert music friends | go to concerts with friends | went to concerts with friends
        friend_karaoke | Karaoke nights | singing karaoke with friends | fun soc | karaoke sing | sing karaoke with friends | sang karaoke with friends
        friendship_rules | Friendship rules | rules of friendship | pl idea | rule friendship | |
        friend_groups | Friend groups | groups of friends | pl | group friends | |
        friend_nicknames | Nicknames among friends | nicknames | pl | nickname name | |
        friend_drifting | Losing touch | losing touch with friends | neg | lose touch friend | |
        reconnecting | Reconnecting | getting back in touch with old friends | fun soc | old friends contact | get back in touch with old friends | got back in touch with old friends
        friend_support | Helping friends | helping a friend in trouble | soc | help friend trouble | help a friend in trouble | helped a friend in trouble
        friend_coffee | Coffee with friends | meeting friends for coffee | fun soc daily | coffee cafe meet | meet friends for coffee | met friends for coffee
        friend_parties | House parties | house parties | pl | party house | |
        friend_differences | Different friends | friends who are very different from you | pl | different friend | |
        friend_pets | Friends' pets | your friends' pets | pl | pet dog cat | |
        friend_promises | Promises | keeping promises to friends | soc | promise keep | keep promises to friends | kept promises to friends
        friend_late | Late friends | friends who are always late | pl neg | late wait | |
        friend_gossip | Gossip | gossip | neg | gossip rumor | |
        friend_shopping | Shopping with friends | going shopping with friends | fun soc place | shopping friends | go shopping with friends | went shopping with friends
        friend_studying | Studying with friends | studying with friends | soc | study friends | study with friends | studied with friends
        friend_language | Friends from other countries | friends from other countries | pl | foreign friend country | |
        friend_reunions | Class reunions | class reunions | pl | reunion class school | |
        friend_trust | Trusting friends | trust between friends | idea | trust friend | |
        friend_sharing | Sharing things | sharing things with friends | soc | share lend friend | share things with friends | shared things with friends
        friend_weekends_away | Weekends away | weekends away with friends | pl | weekend away trip | |
        friend_inside_jokes | Inside jokes | inside jokes | pl | joke funny | |
        friend_cinema_choice | Choosing a film | choosing a film with friends | soc | choose film friends | choose a film with friends | chose a film with friends
        friend_walks | Walks with friends | going for walks with friends | fun soc daily | walk friends | go for walks with friends | went for walks with friends
        friend_bbq | Barbecues | barbecues with friends | pl | barbecue grill | |
        friend_text_replies | Slow replies | friends who reply slowly | pl neg | reply message slow | |
        friend_compliment_giving | Thank-you messages | thanking your friends | soc | thank thanks | thank your friends | thanked your friends
        friend_making_adults | Making friends as an adult | making friends as an adult | soc | adult friends new | make friends as an adult | made friends as an adult
        friend_book_club | Book clubs | book clubs | pl place | book club reading | |
    """),
    "work": parse("""
        work_desks | Your desk at work | your desk at work |  | desk office | |
        open_offices | Open-plan offices | open-plan offices | pl place | open office desk | |
        work_coffee | Coffee at work | coffee breaks at work | pl | coffee break | |
        work_phone_calls | Work phone calls | phone calls at work | pl | phone call work | |
        work_travel | Traveling for work | traveling for work | gear | travel work trip | travel for work | traveled for work
        first_day_work | First days at work | first days at a new job | pl | first day new job | |
        work_feedback | Feedback at work | feedback from your boss |  | feedback boss review | |
        work_goals | Work goals | goals at work | pl | goal target work | |
        work_friends | Friends at work | friends at work | pl | friend coworker | |
        work_computers | Computers at work | computers at work | pl use | computer laptop work | |
        work_noise | Noisy offices | noisy offices | pl neg | noise office loud | |
        work_lunch_cooking | Bringing lunch to work | bringing lunch to work | chore daily | lunch work box | bring lunch to work | brought lunch to work
        work_plans | Planning your week | planning your work week | chore | plan week work | plan your work week | planned your work week
        work_holidays | Holidays from work | holidays from work | pl | holiday vacation leave | |
        sick_days | Sick days | sick days | pl | sick ill day | |
        work_rules | Office rules | office rules | pl idea | rule office | |
        work_skills | Work skills | learning new skills at work | skill | skill learn work | learn new skills at work | learned new skills at work
        work_mentoring | Helping new coworkers | helping new coworkers | soc | help new coworker | help new coworkers | helped new coworkers
        work_tools | Work tools | the tools you use at work | pl use | tool software work | |
        work_motivation | Motivation at work | motivation at work | abs | motivation work | |
        job_satisfaction | Job satisfaction | job satisfaction | abs | satisfaction happy job | |
        flexible_hours | Flexible hours | flexible working hours | pl idea | flexible hours | |
        work_from_cafes | Working in cafes | working in cafes | place | cafe laptop work | work in cafes | worked in cafes
        job_titles | Job titles | job titles | pl | title job name | |
        work_clothes_casual | Casual Fridays | casual Fridays | pl | casual friday clothes | |
        work_awards | Awards at work | awards at work | pl | award prize work | |
        work_commute_reading | Reading on the commute | reading on your way to work | daily | read commute train | read on your way to work | read on your way to work
        work_conflict | Conflict at work | conflicts at work | pl neg | conflict argue work | |
        work_late_emails | Late-night emails | emails after work hours | pl neg | email late night | |
        work_small_talk | Small talk at work | small talk at work |  | small talk chat | |
        work_volunteering | Volunteering through work | volunteering with your company | soc | volunteer company help | volunteer with your company | volunteered with your company
        work_appraisals | Performance reviews | performance reviews | pl | review performance boss | |
        work_kitchens | Office kitchens | office kitchens | pl place | kitchen office fridge | |
        work_benefits | Job benefits | job benefits | pl | benefits insurance holiday | |
        work_hobbies_link | Hobbies and work | hobbies that help at work | pl | hobby work skill | |
    """),
    "business": parse("""
        business_cards | Business cards | business cards | pl use | card business contact | |
        business_plans | Business plans | business plans | pl | plan business | |
        logos | Logos | logos | pl | logo brand design | |
        coffee_shops_biz | Coffee shop businesses | coffee shop businesses | pl place | coffee shop business | |
        delivery_apps | Delivery apps | delivery apps | pl use | delivery app order | |
        subscriptions_biz | Subscription businesses | subscription services | pl buy | subscription service monthly | |
        crowdfunding | Crowdfunding | crowdfunding | idea | crowdfunding fund project | |
        work_from_home_biz | Home businesses | running a business from home | skill | home business run | run a business from home | ran a business from home
        business_names | Business names | business names | pl | name company | |
        packaging | Packaging | product packaging |  | packaging box plastic | |
        business_emails | Business emails | writing business emails | skill chore | email write business | write business emails | wrote business emails
        trade_shows | Trade shows | trade shows | pl place | trade show fair | |
        prices_setting | Setting prices | setting prices | skill | price set cost | set prices | set prices
        shop_windows | Shop windows | shop windows | pl | window display shop | |
        influencers | Influencers | influencers | pl idea | influencer social media | |
        local_businesses | Local businesses | local businesses | pl place | local business shop | |
        business_rivalry | Business rivalry | rivalry between companies | idea | rival company compete | |
        company_culture | Company culture | company culture | idea | culture company values | |
        business_books | Business books | business books | pl buy | book business read | |
        business_lunches | Business lunches | business lunches | pl | lunch business client | |
        selling_online | Selling things online | selling things online | skill | sell online website | sell things online | sold things online
        customer_reviews_writing | Writing reviews | writing reviews | | review write online | write reviews | wrote reviews
        advertising_tv | TV adverts | TV adverts | pl | advert tv commercial | |
        slogans | Slogans | slogans | pl | slogan advert | |
        business_risks | Business risks | taking risks in business | skill | risk business | take risks in business | took risks in business
        free_samples | Free samples | free samples | pl | sample free | |
        business_hours | Opening hours | opening hours | pl | open hours shop | |
        company_events | Company events | company events | pl | event company | |
        ethical_business | Ethical companies | ethical companies | pl idea | ethical company green | |
        business_apps | Business apps | business apps | pl use | app business tool | |
        bosses_young | Young entrepreneurs | young entrepreneurs | pl | young entrepreneur business | |
        cash_flow | Money problems in business | money problems in small businesses | pl neg | money problem business | |
        business_deals | Making deals | making deals | skill | deal agree | make deals | made deals
        business_success | Business success | business success | abs | success business | |
        chain_stores | Chain stores | chain stores | pl place | chain store shop | |
    """),
    "shopping": parse("""
        clothes_shopping | Clothes shopping | shopping for clothes | fun | clothes shop buy | shop for clothes | shopped for clothes
        shopping_alone | Shopping alone | shopping alone | fun | alone shop | shop alone | shopped alone
        price_comparison | Comparing prices | comparing prices | skill chore | price compare cheap | compare prices | compared prices
        shopping_apps | Shopping apps | shopping apps | pl use | app shop online | |
        discount_codes | Discount codes | discount codes | pl use | discount code coupon | |
        department_stores | Department stores | department stores | pl place | department store | |
        corner_shops | Corner shops | corner shops | pl place | corner shop small | |
        shopping_centers_food | Food courts | food courts | pl place | food court mall | |
        hats | Hats | hats | pl buy | hat cap | |
        bags | Bags | bags | pl buy | bag handbag backpack | |
        jewelry | Jewelry | jewelry | buy | jewelry ring necklace | |
        watches | Watches | watches | pl buy use | watch wrist time | |
        sunglasses | Sunglasses | sunglasses | pl buy | sunglasses sun | |
        toys | Toys | toys | pl buy | toy children game | |
        home_decor | Home decorations | home decorations | pl buy | decoration home | |
        stationery | Stationery | stationery | buy | pen notebook paper | |
        shopping_mistakes | Bad purchases | bad purchases | pl neg | mistake bought regret | |
        big_purchases | Big purchases | big purchases | pl | expensive buy big | |
        loyalty_points | Loyalty points | collecting loyalty points | | points card collect | collect loyalty points | collected loyalty points
        shopping_crowds | Crowded shops | crowded shops | pl neg | crowd busy shop | |
        self_checkouts | Self-checkouts | self-checkouts | pl use | checkout self machine | |
        price_tags | Price tags | price tags | pl | price tag label | |
        gift_cards | Gift cards | gift cards | pl buy use | gift card voucher | |
        shopping_music | Music in shops | music in shops |  | music shop song | |
        shop_assistants | Shop assistants | shop assistants | pl | assistant staff shop | |
        sport_shops | Sports shops | sports shops | pl place | sports shop | |
        flower_shops | Flower shops | flower shops | pl place | flower shop | |
        vintage_clothes | Vintage clothes | vintage clothes | pl buy | vintage old clothes | |
        shopping_weekend | Weekend shopping | shopping on the weekend | fun | weekend shop | shop on the weekend | shopped on the weekend
        shopping_list_apps | Planning purchases | planning what to buy | chore | plan buy list | plan what to buy | planned what to buy
        free_delivery | Free delivery | free delivery |  | delivery free shipping | |
        shopping_bags_reusable | Reusable bags | reusable bags | pl use | bag reuse | |
        electronics_shops | Electronics shops | electronics shops | pl place | electronics shop | |
        clothes_sizes | Clothes sizes | clothes sizes | pl neg | size small large | |
        local_products | Local products | local products | pl buy | local made product | |
    """),
    "restaurants": parse("""
        burgers | Burgers | burgers | pl buy | burger fries | |
        soups | Soups | soups | pl | soup bowl | |
        salads | Salads | salads | pl | salad vegetables | |
        seafood | Seafood | seafood | buy | seafood fish shrimp | |
        bakeries | Bakeries | bakeries | pl place | bakery bread cake | |
        steak | Steak houses | steak houses | pl place | steak meat | |
        ice_cream_shops | Ice cream shops | ice cream shops | pl place | ice cream | |
        tea_houses | Tea houses | tea houses | pl place | tea house | |
        kids_menus | Kids' menus | kids' menus | pl | kids menu children | |
        outdoor_seating | Eating outside | eating outside at a restaurant | fun | outside terrace | eat outside at a restaurant | ate outside at a restaurant
        food_trucks | Food trucks | food trucks | pl place | food truck | |
        restaurant_music | Music in restaurants | music in restaurants |  | music restaurant | |
        restaurant_reviews | Restaurant reviews | restaurant reviews | pl use | review restaurant star | |
        birthday_dinners | Birthday dinners | birthday dinners | pl | birthday dinner | |
        chopsticks | Chopsticks | eating with chopsticks | skill | chopsticks eat | eat with chopsticks | ate with chopsticks
        sharing_plates | Sharing dishes | sharing dishes | soc | share dish | share dishes | shared dishes
        table_manners | Table manners | table manners | pl idea | manners table polite | |
        drinks_menu | Soft drinks | soft drinks | pl buy | drink soda juice | |
        set_menus | Set menus | set menus | pl | set menu lunch | |
        lunch_specials | Lunch deals | lunch deals | pl | lunch deal cheap | |
        famous_chefs | Famous chefs | famous chefs | pl | chef famous cook | |
        open_kitchens | Open kitchens | open kitchens | pl | kitchen chef watch | |
        late_night_food | Late-night food | eating late at night | fun | late night eat | eat late at night | ate late at night
        restaurant_queues | Restaurant queues | waiting for a table | neg | wait table queue | |
        hotel_breakfasts | Hotel breakfasts | hotel breakfasts | pl | hotel breakfast buffet | |
        dumplings | Dumplings | dumplings | pl | dumpling | |
        curry | Curry | curry | | curry spicy | |
        tacos | Tacos | tacos | pl | taco mexican | |
        pasta | Pasta | pasta | | pasta italian | |
        theme_restaurants | Theme restaurants | theme restaurants | pl place | theme restaurant | |
        restaurant_staff_jobs | Working in a restaurant | working in a restaurant | skill | work restaurant job | work in a restaurant | worked in a restaurant
        rooftop_bars | Rooftop restaurants | rooftop restaurants | pl place | rooftop view | |
        healthy_menus | Healthy options | healthy options on menus | pl | healthy option menu | |
        allergies_menus | Food allergies | food allergies in restaurants | pl neg | allergy nuts | |
        smoothies | Smoothies | smoothies | pl buy | smoothie fruit | |
    """),
    "travel": parse("""
        city_breaks | City breaks | city breaks | pl | city break weekend | |
        travel_buddies | Travel companions | travel companions | pl | companion travel friend | |
        maps | Maps | maps | pl use | map directions | |
        travel_apps | Travel apps | travel apps | pl use | app travel booking | |
        suitcases | Suitcases | suitcases | pl buy use | suitcase luggage bag | |
        night_buses | Night buses | night buses | pl | bus night travel | |
        ferries | Ferries | ferries | pl | ferry boat sea | |
        car_rental | Renting a car | renting a car abroad | gear | rent car drive | rent a car abroad | rented a car abroad
        travel_insurance | Travel insurance | travel insurance | buy | insurance travel | |
        lost_luggage | Lost luggage | lost luggage | neg | luggage lost bag | |
        delays | Travel delays | travel delays | pl neg | delay late cancel | |
        hiking_trips | Hiking holidays | hiking holidays | pl | hiking holiday walk | |
        national_parks | National parks | national parks | pl place | park nature national | |
        old_towns | Old towns | old towns | pl place | old town historic | |
        castles | Castles | castles | pl place | castle history | |
        lakes | Lakes | lakes | pl place | lake water swim | |
        deserts | Deserts | deserts | pl place | desert sand | |
        waterfalls | Waterfalls | waterfalls | pl place | waterfall nature | |
        travel_diaries | Travel diaries | keeping a travel diary | fun | diary journal travel | keep a travel diary | kept a travel diary
        postcards | Postcards | sending postcards | fun | postcard send | send postcards | sent postcards
        local_markets_travel | Markets abroad | visiting markets abroad | fun place | market abroad local | visit markets abroad | visited markets abroad
        travel_budget | Traveling on a budget | traveling on a budget | skill | budget cheap travel | travel on a budget | traveled on a budget
        luxury_travel | Luxury travel | luxury travel | idea | luxury hotel expensive | |
        holiday_homes | Holiday rentals | holiday rentals | pl place | rental apartment holiday | |
        travel_vaccines | Travel health | staying healthy while traveling | chore | health sick travel | stay healthy while traveling | stayed healthy while traveling
        weekend_trips | Weekend trips | weekend trips | pl | weekend trip short | |
        travel_food_fears | Strange food abroad | trying strange food abroad | fun | strange food try | try strange food abroad | tried strange food abroad
        hitchhiking | Hitchhiking | hitchhiking | | hitchhike ride | hitchhike | hitchhiked
        tour_guides | Tour guides | tour guides | pl | guide tour | |
        bucket_lists | Travel bucket lists | travel bucket lists | pl | bucket list dream | |
        time_zones | Time zones | time zones | pl | time zone clock | |
        border_crossings | Border crossings | crossing borders | | border passport | cross borders | crossed borders
        travel_souvenir_food | Bringing food home | bringing food home from trips | fun | food home trip | bring food home from trips | brought food home from trips
        sunrise_trips | Watching the sunrise | watching the sunrise on holiday | fun | sunrise early view | watch the sunrise on holiday | watched the sunrise on holiday
        travel_alone_dining | Eating alone abroad | eating alone in restaurants abroad | | eat alone restaurant | eat alone in restaurants abroad | ate alone in restaurants abroad
    """),
    "technology": parse("""
        smartwatches | Smartwatches | smartwatches | pl use buy | smartwatch watch | |
        tablets | Tablets | tablets | pl use buy | tablet ipad | |
        printers | Printers | printers | pl use buy | printer print | |
        chargers | Chargers | chargers | pl use | charger battery | |
        cloud_storage | Cloud storage | cloud storage | use | cloud storage files | |
        emails_tech | Email | email | use | email inbox | |
        notifications | Notifications | notifications | pl neg | notification alert | |
        updates | Software updates | software updates | pl | update software | |
        tech_shops | Tech shops | tech shops | pl place | shop electronics | |
        cameras | Digital cameras | digital cameras | pl use buy | camera photo | |
        game_consoles | Game consoles | game consoles | pl use buy | console games | |
        smart_speakers | Smart speakers | smart speakers | pl use buy | speaker voice assistant | |
        online_maps | Online maps | online maps | pl use | map gps navigation | |
        tech_news | Tech news | reading tech news | fun daily | tech news read | read tech news | read tech news
        building_computers | Building computers | building your own computer | skill gear | build computer pc | build your own computer | built your own computer
        photo_editing | Editing photos | editing photos | skill fun | edit photo filter | edit photos | edited photos
        video_editing | Editing videos | editing videos | skill fun | edit video | edit videos | edited videos
        spam | Spam | spam | neg | spam junk email | |
        fake_news | Fake news | fake news | neg idea | fake news false | |
        online_shopping_tech | Buying tech online | buying tech online | | buy online tech | buy tech online | bought tech online
        old_phones | Old phones | old phones | pl | phone old | |
        tech_for_elderly | Tech for older people | technology for older people | idea | older people technology | |
        keyboards | Keyboards | keyboards | pl use | keyboard typing | |
        typing | Typing | typing fast | skill | type keyboard fast | type fast | typed fast
        voice_assistants | Voice assistants | voice assistants | pl use | voice assistant speak | |
        qr_codes | QR codes | QR codes | pl use | qr code scan | |
        wifi | Wi-Fi | Wi-Fi | use | wifi internet connection | |
        dead_batteries | Dead batteries | dead batteries | pl neg | battery dead charge | |
        tech_addiction | Tech addiction | tech addiction | neg idea | addiction phone screen | |
        space_tech | Space technology | space technology | idea | space rocket satellite | |
        3d_printing | 3D printing | 3D printing | idea | 3d print printer | |
        smart_cars | Self-driving cars | self-driving cars | pl idea | self-driving car | |
        online_reviews_tech | Tech reviews | watching tech reviews | fun | review video tech | watch tech reviews | watched tech reviews
        tech_jobs | Tech jobs | tech jobs | pl | job tech programmer | |
        wearables | Fitness trackers | fitness trackers | pl use buy | tracker fitness steps | |
    """),
    "education": parse("""
        school_bags | School bags | school bags | pl buy | bag backpack school | |
        school_breaks | School breaks | school breaks | pl | break recess | |
        pe_lessons | PE lessons | PE lessons | pl | pe sport lesson | |
        music_lessons | Music lessons | music lessons | pl | music lesson | |
        geography | Geography | geography |  | geography maps countries | |
        chemistry | Chemistry | chemistry |  | chemistry lab | |
        school_clubs | School clubs | school clubs | pl | club school | |
        school_friends | School friends | school friends | pl | friend school class | |
        favorite_teachers | Favorite teachers | favorite teachers | pl | teacher favorite | |
        dictionaries | Dictionaries | dictionaries | pl use | dictionary word | |
        spelling | Spelling | spelling | skill | spell spelling | |
        essays | Essays | writing essays | skill chore | essay write | write essays | wrote essays
        class_size | Class sizes | big classes | pl | class size students | |
        school_holidays | School holidays | school holidays | pl | holiday summer school | |
        student_jobs | Student jobs | student jobs | pl | job student | |
        studying_music | Studying with music | studying with music | daily | music study | study with music | studied with music
        study_groups | Study groups | study groups | pl | group study | |
        flashcards | Flashcards | flashcards | pl use | flashcard card | |
        memorizing | Memorizing | memorizing things | skill | memorize remember | memorize things | memorized things
        school_buildings | School buildings | school buildings | pl | building school | |
        graduation | Graduation | graduation ceremonies | pl | graduation ceremony | |
        exams_stress | Exam stress | exam stress | neg | stress exam nervous | |
        late_homework | Late homework | late homework | neg | late homework | |
        student_life | Student life | student life |  | student life university | |
        campus | University campuses | university campuses | pl place | campus university | |
        lectures | Lectures | lectures | pl | lecture professor | |
        scholarships | Scholarships | scholarships | pl | scholarship money | |
        online_courses_free | Free online courses | free online courses | pl use | course free online | |
        school_trips_museum | Museum visits with school | museum visits with your class | pl | museum class visit | |
        presentation_slides | Class presentations | giving class presentations | skill | presentation class | give class presentations | gave class presentations
        school_exams_oral | Speaking tests | speaking tests | pl | speaking test oral | |
        handwriting | Handwriting | handwriting | skill | handwriting write | |
        school_start_times | School start times | early school start times | pl idea | start time early | |
        class_pets | Class pets | class pets | pl | pet class | |
        report_cards | Report cards | report cards | pl | report card grades | |
    """),
    "health": parse("""
        stretching | Stretching | stretching | daily | stretch body | stretch | stretched
        fruit | Eating fruit | eating fruit | daily | fruit apple | eat fruit | ate fruit
        vegetables | Vegetables | vegetables | pl buy | vegetable salad | |
        breakfast_health | Healthy breakfasts | healthy breakfasts | pl | breakfast healthy | |
        steps | Daily steps | walking ten thousand steps a day | daily | steps walk | walk ten thousand steps a day | walked ten thousand steps a day
        headaches | Headaches | headaches | pl neg | headache head pain | |
        back_pain | Back pain | back pain | neg | back pain | |
        hay_fever | Hay fever | hay fever | neg | hay fever pollen | |
        pharmacies | Pharmacies | pharmacies | pl place | pharmacy medicine | |
        medicine | Medicine | medicine | use buy | medicine pills | |
        swimming_health | Swimming for health | swimming for your health | fun | swim pool | swim for your health | swam for your health
        breathing | Breathing exercises | breathing exercises | pl | breathing breath | |
        coffee_health | Too much coffee | too much coffee | neg | coffee caffeine | |
        rest_days | Rest days | rest days | pl | rest day recovery | |
        early_dinners | Early dinners | eating dinner early | daily | dinner early eat | eat dinner early | ate dinner early
        healthy_snacks | Healthy snacks | healthy snacks | pl buy | snack healthy nuts | |
        sports_drinks | Sports drinks | sports drinks | pl buy | drink sport energy | |
        sunburn | Sunburn | sunburn | neg | sunburn sun skin | |
        eye_health | Eye health | screen time and your eyes | idea | eyes screen glasses | |
        glasses | Glasses | glasses | pl use | glasses eyes | |
        first_aid | First aid | first aid | skill | first aid help | |
        hiking_health | Walking in nature | walking in nature | fun | nature walk forest | walk in nature | walked in nature
        hospital_visits | Visiting people in hospital | visiting people in hospital | soc | hospital visit | visit people in hospital | visited people in hospital
        health_insurance | Health insurance | health insurance | buy | insurance health | |
        organic_food | Organic food | organic food | buy idea | organic food | |
        laughter | Laughter | laughing |  | laugh laughter funny | laugh | laughed
        dance_fitness | Dance classes | dance classes | pl | dance class | |
        home_workouts | Home workouts | working out at home | fun daily | workout home | work out at home | worked out at home
        protein | Protein | protein |  | protein meat | |
        late_nights | Late nights | late nights | pl neg | late night tired | |
        flu | The flu | the flu | neg | flu fever sick | |
        health_tips | Health tips | health tips | pl | tip health advice | |
        massage | Massages | massages | pl | massage relax | |
        salt | Salt | salt in food | neg | salt salty | |
        plants_health | Herbal tea | herbal tea | buy | herbal tea | |
    """),
    "entertainment": parse("""
        film_festivals | Film festivals | film festivals | pl place | festival film | |
        sitcoms | Sitcoms | sitcoms | pl | sitcom comedy tv | |
        anime | Anime | anime |  | anime japanese cartoon | |
        musicals | Musicals | musicals | pl | musical show | |
        opera | Opera | opera |  | opera singing | |
        stand_up | Stand-up comedy | stand-up comedy |  | stand-up comedian | |
        radio | Radio | listening to the radio | fun daily | radio listen | listen to the radio | listened to the radio
        quiz_nights | Quiz nights | quiz nights | pl | quiz trivia | |
        cinema_snacks | Cinema snacks | cinema snacks | pl buy | popcorn snack cinema | |
        film_trailers | Film trailers | film trailers | pl | trailer film | |
        action_movies | Action films | action films | pl | action film | |
        romantic_comedies | Romantic comedies | romantic comedies | pl | romantic comedy | |
        science_fiction | Science fiction | science fiction |  | sci-fi science fiction | |
        fantasy_books | Fantasy stories | fantasy stories | pl | fantasy magic dragon | |
        detective_shows | Detective shows | detective shows | pl | detective crime mystery | |
        music_videos | Music videos | music videos | pl | music video | |
        film_remakes | Remakes | film remakes | pl idea | remake film | |
        spoilers | Spoilers | spoilers | pl neg | spoiler ending | |
        bands | Bands | bands | pl | band group music | |
        street_performers | Street performers | street performers | pl | street performer busker | |
        live_music_bars | Live music | live music in bars |  | live music bar | |
        puppet_shows | Puppet shows | puppet shows | pl | puppet show | |
        amusement_arcades | Arcades | arcades | pl place | arcade games | |
        bowling | Bowling | bowling | fun soc | bowling bowl | go bowling | went bowling
        mini_golf | Mini golf | mini golf | fun soc | mini golf | play mini golf | played mini golf
        film_reviews | Film reviews | reading film reviews | fun | review film critic | read film reviews | read film reviews
        drive_in | Outdoor cinemas | outdoor cinemas | pl place | outdoor cinema | |
        celebrity_news | Celebrity gossip | celebrity gossip |  | celebrity gossip | |
        music_charts | Music charts | music charts | pl | chart song hit | |
        game_nights_online | Online game nights | online game nights | pl | online game night | |
        tv_ads | TV commercials | TV commercials | pl neg | commercial advert | |
        old_films | Old films | old films | pl | old film classic | |
        dubbed_films | Dubbed films | dubbed films | pl | dubbed subtitles | |
        subtitles | Subtitles | subtitles | pl use | subtitles reading | |
        magic_shows | Magic shows | magic shows | pl | magic trick | |
    """),
    "hobbies": parse("""
        calligraphy | Calligraphy | calligraphy | fun skill gear | calligraphy pen | do calligraphy | did calligraphy
        cooking_hobby | Cooking new recipes | trying new recipes | fun skill | recipe cook | try new recipes | tried new recipes
        scrapbooking | Scrapbooking | scrapbooking | fun skill gear | scrapbook photos | make a scrapbook | made a scrapbook
        jigsaw | Jigsaw puzzles | doing jigsaw puzzles | fun | jigsaw puzzle | do jigsaw puzzles | did jigsaw puzzles
        crosswords | Crosswords | doing crosswords | fun daily | crossword puzzle | do crosswords | did crosswords
        video_making | Making videos | making videos | fun skill gear | video make film | make videos | made videos
        blogging | Blogging | blogging | fun skill | blog write | write a blog | wrote a blog
        woodwork | Woodwork | woodwork | fun skill gear | wood work carpentry | do woodwork | did woodwork
        candle_making | Candle making | making candles | fun skill gear | candle make | make candles | made candles
        aquariums | Aquariums | keeping fish | fun chore gear | fish aquarium tank | keep fish | kept fish
        language_learning_hobby | Learning languages for fun | learning languages for fun | fun skill | language learn | learn languages for fun | learned languages for fun
        piano | Playing the piano | playing the piano | fun skill gear | piano play | play the piano | played the piano
        drums | Playing the drums | playing the drums | fun skill gear | drums play | play the drums | played the drums
        dance_hobby | Dancing at home | dancing at home | fun | dance home music | dance at home | danced at home
        cycling_hobby | Cycling for fun | cycling for fun | fun gear place | bike cycle ride | go cycling | went cycling
        running_clubs | Running clubs | running clubs | pl | running club | |
        coin_collecting | Coin collecting | collecting coins | fun | coin collect | collect coins | collected coins
        stamp_collecting | Stamp collecting | collecting stamps | fun | stamp collect | collect stamps | collected stamps
        film_photography | Film cameras | taking photos with a film camera | fun skill gear | film camera photo | take photos with a film camera | took photos with a film camera
        embroidery | Embroidery | embroidery | fun skill gear | embroidery thread | do embroidery | did embroidery
        magic_tricks | Magic tricks | doing magic tricks | fun skill | magic trick | do magic tricks | did magic tricks
        poetry | Writing poetry | writing poetry | fun skill | poem poetry | write poetry | wrote poetry
        bird_feeders | Bird feeders | bird feeders | pl | bird feeder | |
        home_brewing | Making lemonade | making homemade lemonade | fun | lemonade homemade | make homemade lemonade | made homemade lemonade
        camping_hobby | Wild camping | wild camping | fun gear place | wild camping tent | go wild camping | went wild camping
        rock_collecting | Collecting stones | collecting stones | fun | stone rock collect | collect stones | collected stones
        sketching | Sketching | sketching outdoors | fun skill | sketch draw | sketch outdoors | sketched outdoors
        sudoku | Sudoku | doing sudoku | fun daily | sudoku numbers | do sudoku | did sudoku
        lego | Building with blocks | building with blocks | fun | blocks lego build | build with blocks | built with blocks
        hobby_classes | Hobby classes | hobby classes | pl | class hobby course | |
        hobby_costs | Expensive hobbies | hobby equipment | buy | equipment gear cost | |
        mushroom_picking | Picking mushrooms | picking mushrooms | fun place | mushroom forest | pick mushrooms | picked mushrooms
        flower_arranging | Flower arranging | arranging flowers | fun skill | flowers arrange | arrange flowers | arranged flowers
        quilting | Quilting | quilting | fun skill gear | quilt sew | make quilts | made quilts
        hobby_friends | Hobby groups | hobby groups | pl | group club hobby | |
    """),
    "sports": parse("""
        badminton | Badminton | playing badminton | fun soc gear skill | badminton racket | play badminton | played badminton
        baseball | Baseball | baseball |  | baseball bat | |
        rugby | Rugby | rugby |  | rugby ball | |
        cricket | Cricket | cricket |  | cricket bat | |
        ice_skating | Ice skating | ice skating | fun skill place | skate ice | go ice skating | went ice skating
        skateboarding | Skateboarding | skateboarding | fun skill gear | skateboard skate | skateboard | skateboarded
        horse_riding | Horse riding | horse riding | fun skill gear | horse ride | go horse riding | went horse riding
        rowing | Rowing | rowing | fun skill gear | row boat | go rowing | went rowing
        diving | Scuba diving | scuba diving | fun skill gear place | dive diving | go scuba diving | went scuba diving
        jogging | Jogging | jogging | fun daily | jog run | go jogging | went jogging
        sports_news | Sports news | following sports news | fun daily | news sport scores | follow sports news | followed sports news
        sports_bars | Sports bars | sports bars | pl place | bar match watch | |
        world_cup | The World Cup | the World Cup |  | world cup football | |
        sports_stars | Sports stars | sports stars | pl | star player famous | |
        referees | Referees | referees | pl | referee rules | |
        sports_tickets | Match tickets | match tickets | pl buy | ticket match | |
        team_shirts | Team shirts | team shirts | pl buy | shirt jersey team | |
        sports_videos | Sports highlights | watching sports highlights | fun daily | highlights video | watch sports highlights | watched sports highlights
        losing_games | Losing | losing a game | neg | lose game | |
        winning | Winning | winning |  | win trophy | |
        sports_training | Training | training | chore skill | train practice | train | trained
        personal_trainers | Personal trainers | personal trainers | pl | trainer coach gym | |
        sports_rules | Sports rules | sports rules | pl | rule sport | |
        sports_parents | Sports parents | parents at children's games | pl | parents cheer | |
        sports_and_money | Money in sport | money in sport | idea | money salary sport | |
        sports_doping | Cheating in sport | cheating in sport | neg idea | cheat doping | |
        women_sports | Women's sports | women's sports | pl idea | women sport | |
        local_teams | Local teams | local sports teams | pl | local team club | |
        sports_warmup | Warming up | warming up before sport | chore | warm up stretch | warm up before sport | warmed up before sport
        trampolines | Trampolines | jumping on a trampoline | fun | trampoline jump | jump on a trampoline | jumped on a trampoline
        archery | Archery | archery | fun skill gear | archery bow arrow | try archery | tried archery
        sailing | Sailing | sailing | fun skill gear place | sail boat | go sailing | went sailing
        fencing | Fencing | fencing | fun skill gear | fencing sword | |
        sports_commentators | Commentators | sports commentators | pl | commentator tv | |
        sports_mascots | Mascots | team mascots | pl | mascot team | |
    """),
    "weather": parse("""
        drizzle | Light rain | light rain |  | drizzle rain light | |
        humidity | Humid days | humid days | pl neg | humid sticky | |
        frost | Frosty mornings | frosty mornings | pl | frost ice morning | |
        hail | Hail | hail | neg | hail ice | |
        cloudy_days | Cloudy days | cloudy days | pl | cloud grey | |
        clear_skies | Clear skies | clear skies | pl | clear sky blue | |
        weather_clothes | Dressing for the weather | dressing for the weather | chore | clothes dress weather | dress for the weather | dressed for the weather
        rain_boots | Rain boots | rain boots | pl buy | boots rain | |
        raincoats | Raincoats | raincoats | pl buy use | raincoat rain | |
        fans | Electric fans | electric fans | pl use buy | fan cool | |
        heaters | Heaters | heaters | pl use buy | heater warm | |
        weather_sports | Sports in bad weather | playing sports in bad weather | | sport rain cold | play sports in bad weather | played sports in bad weather
        summer_nights | Summer nights | summer nights | pl | summer night warm | |
        winter_mornings | Winter mornings | winter mornings | pl neg | winter morning dark | |
        long_days | Long summer days | long summer days | pl | long day light | |
        short_days | Short winter days | short winter days | pl neg | short day dark | |
        weather_holidays | Weather on holiday | the weather on holiday |  | holiday weather | |
        weather_news | Weather news | weather news on TV |  | weather tv news | |
        droughts | Droughts | droughts | pl neg | drought dry | |
        weather_dogs | Walking in the rain | walking in the rain | fun | rain walk | walk in the rain | walked in the rain
        sledding | Sledding | sledding | fun | sled snow hill | go sledding | went sledding
        snow_days | Snow days | snow days | pl | snow day school | |
        icy_roads | Icy roads | icy roads | pl neg | ice road slip | |
        weather_sleep | Sleeping in the heat | sleeping in hot weather | neg | sleep hot night | |
        wind_turbines | Wind turbines | wind turbines | pl idea | wind turbine energy | |
        solar_power | Solar power | solar power | idea | solar sun energy | |
        weather_mood_rain | Cozy rainy evenings | cozy rainy evenings | pl | cozy rain evening | |
        weather_picnics | Picnics | having picnics | fun soc | picnic park | have a picnic | had a picnic
        tropical_weather | Tropical weather | tropical weather |  | tropical hot wet | |
        weather_photos | Weather photos | taking photos of the sky | fun | sky photo cloud | take photos of the sky | took photos of the sky
        weather_childhood | Childhood winters | winters when you were a child | pl | winter childhood | |
        weather_warnings | Weather warnings | weather warnings | pl | warning storm alert | |
        moon | The moon | the moon |  | moon night | |
        sunrise | Sunrises | sunrises | pl | sunrise morning | |
        weather_smells | The smell of rain | the smell of rain |  | smell rain | |
    """),
    "relationships": parse("""
        blind_dates | Blind dates | blind dates | pl | blind date | |
        dating_ideas | Date ideas | date ideas | pl | date idea | |
        romantic_dinners | Romantic dinners | romantic dinners | pl | romantic dinner | |
        couple_hobbies | Shared hobbies | hobbies couples share | pl | hobby couple | |
        love_languages | Showing love | showing love | | love show care | |
        texting_partner | Texting your partner | texting your partner | soc daily | text partner | text your partner | texted your partner
        relationship_advice | Relationship advice | relationship advice |  | advice relationship | |
        couple_holidays | Holidays as a couple | holidays as a couple | pl | holiday couple | |
        marriage | Marriage | marriage | idea | marriage married | |
        engagements | Engagements | engagements | pl | engagement ring | |
        friendship_love | Friends who became couples | friends who became couples | pl | friend couple | |
        surprises_love | Surprises | surprising your partner | fun | surprise partner | surprise your partner | surprised your partner
        couple_chores | Chores as a couple | sharing chores as a couple | chore | chores couple | share chores as a couple | shared chores as a couple
        quality_time | Quality time | quality time |  | time together | |
        couple_money | Money in relationships | money in relationships | idea | money couple | |
        age_gaps | Age gaps | age gaps in relationships | pl idea | age gap | |
        love_at_first_sight | Love at first sight | love at first sight | idea | love first sight | |
        family_approval | Family approval | your family's opinion of your partner |  | family approve | |
        dating_rules | Dating rules | dating rules | pl idea | rules dating | |
        flirting | Flirting | flirting | skill | flirt | |
        holding_hands | Public affection | public displays of affection | pl idea | affection public | |
        relationship_space | Personal space | personal space in a relationship | | space alone | |
        best_friend_partner | Your partner as best friend | your partner as your best friend | | partner best friend | |
        wedding_gifts | Wedding gifts | wedding gifts | pl buy | wedding gift | |
        honeymoons | Honeymoons | honeymoons | pl | honeymoon trip | |
        forgiving | Forgiving | forgiving people | skill | forgive sorry | forgive people | forgave people
        boundaries | Boundaries | boundaries | pl idea | boundary limit | |
        kindness | Kindness | kindness | abs | kind kindness | |
        neighbors_friendly | Friendly neighbors | friendly neighbors | pl | neighbor friendly | |
        colleague_relationships | Workplace relationships | relationships at work | pl idea | work relationship | |
        relationship_songs | Your song | couples' special songs | pl | song special | |
        pets_couples | Pets and couples | getting a pet together | fun | pet together | get a pet together | got a pet together
        moving_in | Moving in together | moving in together | chore | move in together | move in together | moved in together
        relationship_goals | Relationship goals | relationship goals | pl | goal couple | |
        loneliness_love | Being single | being single |  | single alone | |
    """),
    "personal_development": parse("""
        journaling_pd | Daily journaling | writing a daily journal | daily | journal write | write a daily journal | wrote a daily journal
        reading_daily | Reading every day | reading every day | daily | read daily book | read every day | read every day
        learning_online_pd | Online courses | taking online courses | skill | course online | take online courses | took online courses
        stress_management | Managing stress | managing stress | skill | stress manage | manage stress | managed stress
        listening_skills | Listening skills | listening skills | pl skill | listen listening | |
        speaking_up | Speaking up | speaking up in meetings | skill | speak up meeting | speak up in meetings | spoke up in meetings
        saying_yes | Saying yes | saying yes to new things | fun | yes new | say yes to new things | said yes to new things
        bucket_list_pd | Bucket lists | bucket lists | pl | bucket list dream | |
        morning_routines_pd | Morning routines | morning routines | pl | morning routine | |
        evening_reflection | Reflecting on your day | reflecting on your day | daily | reflect day | reflect on your day | reflected on your day
        kindness_pd | Small acts of kindness | small acts of kindness | pl | kind help | |
        self_discipline | Self-discipline | self-discipline | abs | discipline control | |
        resilience | Resilience | resilience | abs | resilience strong | |
        curiosity | Curiosity | curiosity | abs | curious question | |
        courage | Courage | courage | abs | brave courage | |
        learning_from_others | Learning from others | learning from other people | skill | learn others | learn from other people | learned from other people
        personal_values | Personal values | personal values | pl | values belief | |
        work_life_pd | Rest | rest | abs | rest relax | |
        decluttering | Decluttering | decluttering your home | chore | declutter clean things | declutter your home | decluttered your home
        minimalism | Minimalism | minimalism | idea | minimal less | |
        to_do_pd | Priorities | priorities | pl | priority important | |
        self_talk | Self-talk | talking to yourself | | talk yourself | talk to yourself | talked to yourself
        vision_boards | Vision boards | vision boards | pl | vision board | |
        challenges_30 | 30-day challenges | 30-day challenges | pl | challenge day | |
        retreats | Retreats | retreats | pl place | retreat quiet | |
        podcasts_pd | Self-improvement podcasts | self-improvement podcasts | pl | podcast improve | |
        learning_mistakes | Learning from failure | learning from failure | skill | failure learn | learn from failure | learned from failure
        habits_bad | Bad habits | bad habits | pl neg | bad habit | |
        willpower | Willpower | willpower | abs | willpower control | |
        sleep_routines | Bedtime routines | bedtime routines | pl | bedtime routine | |
        personality_tests | Personality tests | personality tests | pl | personality test | |
        hobbies_pd | Trying new hobbies | trying new hobbies | fun | hobby new try | try new hobbies | tried new hobbies
        volunteering_pd | Helping your community | helping your community | soc | community help | help your community | helped your community
        wisdom | Advice from older people | advice from older people |  | advice older wisdom | |
        happiness | Happiness | happiness | abs | happy happiness | |
    """),
    "job_interviews": parse("""
        interview_preparation | Preparing for interviews | preparing for an interview | chore skill | prepare interview | prepare for an interview | prepared for an interview
        interview_tests | Interview tests | tests in interviews | pl | test interview | |
        tricky_questions | Tricky questions | tricky interview questions | pl | tricky question | |
        interview_stories | Interview stories | interview stories | pl | interview story | |
        dream_employer | Dream employers | dream employers | pl | company dream employer | |
        portfolios | Portfolios | portfolios | pl use | portfolio work | |
        interview_timing | Being on time | arriving on time for interviews | chore | late time arrive | arrive on time for interviews | arrived on time for interviews
        handshakes | Handshakes | handshakes | pl | handshake hand | |
        eye_contact | Eye contact | eye contact |  | eye contact look | |
        small_talk_interviews | Small talk in interviews | small talk in interviews |  | small talk chat | |
        asking_questions | Asking questions | asking questions in interviews | skill | ask question | ask questions in interviews | asked questions in interviews
        notice_periods | Notice periods | notice periods | pl | notice leave job | |
        probation | Probation periods | probation periods | pl | probation trial | |
        career_changes | Career changes | changing careers | | change career | change careers | changed careers
        gaps_cv | Gaps in your CV | gaps in your CV | pl neg | gap cv | |
        hobbies_cv | Hobbies on a CV | hobbies on a CV | pl | hobby cv | |
        job_titles_interview | Job descriptions | job descriptions | pl | job description | |
        work_experience | Work experience | work experience |  | experience job | |
        part_time_jobs_students | First jobs | first jobs | pl | first job | |
        interview_panels | Interview panels | interview panels | pl | panel interviewer | |
        phone_interviews | Phone interviews | phone interviews | pl | phone interview call | |
        interview_feedback | Interview feedback | feedback after interviews |  | feedback interview | |
        negotiating_offers | Negotiating offers | negotiating a job offer | skill | negotiate offer | negotiate a job offer | negotiated a job offer
        career_advice | Career advice | career advice |  | career advice | |
        job_websites | Job websites | job websites | pl use | website job search | |
        self_introduction | Introducing yourself | introducing yourself | skill | introduce yourself | introduce yourself | introduced yourself
        interview_success | Getting the job | getting the job | | job offer success | get the job | got the job
        mock_interviews | Mock interviews | mock interviews | pl | mock practice | |
        work_permits | Work permits | work permits | pl | permit visa work | |
        interview_lunch | Interview nerves food | eating before an interview |  | eat breakfast interview | eat before an interview | ate before an interview
        dress_codes_interview | Smart shoes | smart shoes | pl buy | shoes smart | |
        motivation_letters | Motivation letters | motivation letters | pl | letter motivation | |
        career_fairs_online | Online job events | online job events | pl | online event job | |
        soft_skills | Soft skills | soft skills | pl | soft skill communication | |
        job_interview_follow_up | Following up | following up after an interview | chore | follow up email | follow up after an interview | followed up after an interview
    """),
    "money": parse("""
        piggy_saving | Saving for something big | saving for something big | chore | save goal big | save for something big | saved for something big
        shopping_budget | Spending limits | spending limits | pl | limit spend | |
        bills_money | Monthly bills | monthly bills | pl neg | bill monthly | |
        money_apps | Money apps | money apps | pl use | app money budget | |
        cashback | Cashback | cashback | use | cashback reward | |
        loans | Loans | loans | pl | loan borrow bank | |
        pensions | Pensions | pensions | pl | pension retire | |
        insurance | Insurance | insurance | buy | insurance policy | |
        money_gifts | Money as a gift | giving money as a gift | | gift money | give money as a gift | gave money as a gift
        second_jobs | Second jobs | second jobs | pl | second job extra | |
        money_mistakes | Money mistakes | money mistakes | pl neg | mistake money | |
        financial_goals | Financial goals | financial goals | pl | goal money | |
        house_prices | House prices | house prices | pl neg | house price | |
        car_costs | Owning a car | the cost of owning a car | neg | car cost petrol | |
        money_kids | Teaching kids about money | teaching children about money | skill | children money teach | teach children about money | taught children about money
        price_rises | Rising prices | rising prices | pl neg | price rise inflation | |
        cheap_meals | Cheap meals | cheap meals | pl | cheap meal | |
        free_activities | Free activities | free activities | pl | free activity | |
        money_stress | Money worries | money worries | pl neg | worry money | |
        currencies | Foreign money | foreign currencies | pl use | currency exchange | |
        splitting_bills | Splitting the bill | splitting the bill | soc | split bill | split the bill | split the bill
        tipping_money | Leaving tips | leaving tips | | tip waiter | leave tips | left tips
        rich_people | Rich people | rich people | pl | rich wealthy | |
        saving_challenges | Saving challenges | saving challenges | pl | challenge save | |
        money_jars | Money jars | keeping cash in a jar | | jar cash | keep cash in a jar | kept cash in a jar
        online_payments | Online payments | online payments | pl use | payment online | |
        paydays | Payday | payday |  | payday salary | |
        money_books | Money books | books about money | pl | book money | |
        spending_habits | Spending habits | spending habits | pl | spend habit | |
        lending_family | Lending money to family | lending money to family | | lend family | lend money to family | lent money to family
        retirement_saving | Saving for later | saving for retirement | chore | retire save | save for retirement | saved for retirement
        coupons | Coupons | coupons | pl use | coupon discount | |
        money_happiness | Money and happiness | money and happiness | idea | money happy | |
        selling_old_things | Selling old things | selling old things | | sell old | sell old things | sold old things
        price_haggling | Haggling | haggling | skill | haggle price | haggle | haggled
    """),
    "smalltalk": parse("""
        favorite_seasons | Favorite seasons | favorite seasons | pl | season favorite | |
        morning_person | Morning people | being a morning person |  | morning person early | |
        weekend_sleep | Weekend lie-ins | sleeping late on weekends | fun daily | sleep late weekend | sleep late on weekends | slept late on weekends
        favorite_foods | Favorite foods | favorite foods | pl | food favorite | |
        pets_smalltalk | Cats and dogs | cats and dogs | pl | cat dog pet | |
        songs_stuck | Catchy songs | catchy songs | pl | song catchy | |
        holidays_next | Next holiday | your next holiday |  | holiday next | |
        cafes_smalltalk | Favorite cafes | favorite cafes | pl place | cafe coffee | |
        rainy_sundays | Lazy Sundays | lazy Sundays | pl | sunday lazy | |
        spicy_or_sweet | Sweet food | sweet food |  | sweet sugar | |
        summer_fun | Summer | summer |  | summer hot | |
        windows_views | Views from your window | the view from your window |  | view window | |
        handwriting_smalltalk | Writing by hand | writing by hand | | write hand pen | write by hand | wrote by hand
        birthdays_cakes | Birthday cakes | birthday cakes | pl | cake birthday | |
        dreams_night | Dreams | dreams at night | pl | dream sleep | |
        favorite_words | Favorite words | favorite words | pl | word favorite | |
        local_food_smalltalk | Local food | food from your hometown |  | food hometown | |
        board_games_smalltalk | Card games | card games | pl | card game | |
        coffee_or_tea | Hot drinks | hot drinks | pl | coffee tea drink | |
        cooking_smalltalk | Cooking | cooking | fun skill | cook kitchen | cook | cooked
        music_today | Music | music |  | music song | |
        moving_cities | Moving to a new city | moving to a new city |  | move city new | move to a new city | moved to a new city
        childhood_games | Childhood games | childhood games | pl | game child | |
        street_food_smalltalk | Snacks on the street | street snacks | pl | snack street | |
        kind_strangers | Kind strangers | kind strangers | pl | stranger kind | |
        sky_watching | Clouds | clouds | pl | cloud sky | |
        bicycles | Bicycles | bicycles | pl use | bike bicycle | |
        tv_tonight | TV tonight | TV tonight |  | tv tonight show | |
        good_books | Good books | good books | pl | book read | |
        early_birds | Early mornings | early mornings | pl | early morning | |
        local_parks | Parks near you | parks near your home | pl place | park near | |
        sea | The sea | the sea |  | sea beach water | |
        favorite_apps | Favorite apps | favorite apps | pl use | app phone | |
        seasons_clothes | Cozy clothes | cozy clothes | pl buy | cozy sweater | |
        fun_facts | Fun facts | fun facts | pl | fact fun | |
    """),
}
