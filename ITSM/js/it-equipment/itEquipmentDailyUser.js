window.itEquipmentDailyUser = {
    renderForm() {
        /*
         * Render first, then initialize the database load on the next task.
         * This ensures the maintenance form has already been inserted into
         * #maintenance-form-display before the shared module tries to hydrate
         * the selected date from Maintenance_Forms.
         */
        const html = window.itEquipmentDailyShared.render('user', { skipInitialize: true });

        window.setTimeout(() => {
            try {
                if (
                    window.itEquipmentDailyShared &&
                    typeof window.itEquipmentDailyShared.initialize === 'function'
                ) {
                    window.itEquipmentDailyShared.initialize('user');
                }
            } catch (error) {
                console.error('IT Equipment Daily Monitoring user initialization failed:', error);
            }
        }, 0);

        return html;
    },

    async save() {
        try {
            const result = await window.itEquipmentDailyShared.save();

            if (!result?.success) {
                throw new Error(
                    result?.error ||
                    result?.message ||
                    'The Daily Monitoring record could not be saved to the database.'
                );
            }

            alert('Success! Your IT Equipment Daily Monitoring form has been submitted.');
        } catch (error) {
            console.error('IT Equipment Daily Monitoring save failed:', error);
            alert(`Unable to submit the IT Equipment Daily Monitoring form.\n${error.message || 'Please try again.'}`);
        }
    }
};
