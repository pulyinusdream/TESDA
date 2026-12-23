window.vehicleScheduleUser = {
    renderForm() {
        const html = window.vehicleScheduleShared.render('user', { skipInitialize: true });

        window.setTimeout(() => {
            try {
                window.vehicleScheduleShared?.initialize?.('user');
            } catch (error) {
                console.error('Vehicle Maintenance Plan user initialization failed:', error);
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

            alert('Success! The Vehicle Maintenance Plan has been submitted.');
            return result;
        } catch (error) {
            console.error('Vehicle Maintenance Plan save failed:', error);
            alert(`Unable to submit the Vehicle Maintenance Plan.\n${error.message || 'Please try again.'}`);
            throw error;
        }
    }
};
