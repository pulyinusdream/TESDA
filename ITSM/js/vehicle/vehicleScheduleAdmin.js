window.vehicleScheduleAdmin = {
    renderForm() {
        const html = window.vehicleScheduleShared.render('admin', { skipInitialize: true });

        window.setTimeout(() => {
            try {
                window.vehicleScheduleShared?.initialize?.('admin');
            } catch (error) {
                console.error('Vehicle Maintenance Plan admin initialization failed:', error);
            }
        }, 0);

        return html;
    },

    async save() {
        try {
            const result = await window.vehicleScheduleShared.save();

            if (!result?.success) {
                throw new Error(
                    result?.error ||
                    result?.message ||
                    'The Vehicle Maintenance Plan could not be saved to the database.'
                );
            }

            alert('Success! The Vehicle Maintenance Plan has been saved.');
            return result;
        } catch (error) {
            console.error('Vehicle Maintenance Plan save failed:', error);
            alert(`Unable to save the Vehicle Maintenance Plan.\n${error.message || 'Please try again.'}`);
            throw error;
        }
    }
};
    